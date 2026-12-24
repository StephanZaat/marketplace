from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordBearer
import jwt
from jwt import PyJWTError as JWTError
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import email as mail
from app.captcha import verify_captcha
from app.config import get_settings
from app.database import get_db
from app.geo import country_for_ip
from app.login_codes import issue_login_code, redeem_login_code, too_many_codes
from app.models.blocked_email import is_email_blocked
from app.limiter import limiter
from app.models.user import User
from app.schemas.user import OtpSendRequest, OtpSendResponse, OtpVerifyRequest, UserMe, Token
from app.token_refresh import needs_refresh, set_refreshed_token

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/token")

# ── Auth helpers ───────────────────────────────────────────────────────────────

# Every kind of token names itself, so one can never stand in for another.
_TOKEN_TYPE = "user"


def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expire_minutes)
    return jwt.encode(
        {"sub": str(user_id), "exp": expire, "typ": _TOKEN_TYPE},
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )


def _token_payload(token: str) -> dict | None:
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    except JWTError:
        return None
    return payload if payload.get("typ") == _TOKEN_TYPE else None


def _active_user(payload: dict | None, db: Session) -> User | None:
    try:
        user_id = int((payload or {}).get("sub"))
    except (TypeError, ValueError):
        return None
    return db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()


def get_current_user(response: Response, token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    payload = _token_payload(token)
    user = _active_user(payload, db)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if needs_refresh(payload, settings.jwt_expire_minutes):
        set_refreshed_token(response, create_access_token(user.id))
    return user


def get_optional_user(
    token: str | None = Depends(OAuth2PasswordBearer(tokenUrl="/api/auth/token", auto_error=False)),
    db: Session = Depends(get_db),
) -> User | None:
    return _active_user(_token_payload(token), db) if token else None


def _find_user(db: Session, email: str) -> User | None:
    """Case-insensitive lookup. Legacy rows may differ only in case; prefer the active one."""
    return (
        db.query(User)
        .filter(func.lower(User.email) == email.strip().lower())
        .order_by(User.is_active.desc(), User.id)
        .first()
    )


# ── OTP endpoints ──────────────────────────────────────────────────────────────

@router.post("/otp-send", response_model=OtpSendResponse)
@limiter.limit("5/minute")
def otp_send(request: Request, data: OtpSendRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    if not verify_captcha(data.frc_captcha_response):
        raise HTTPException(status_code=400, detail="Captcha verification failed")
    if too_many_codes(db, data.email):
        raise HTTPException(status_code=429, detail="Too many login codes requested. Try again in a few minutes.")
    if is_email_blocked(db, data.email):
        raise HTTPException(status_code=403, detail="This email address can't be used on Marketplace.aw")

    is_new_user = _find_user(db, data.email) is None

    otp_token, code = issue_login_code(db, data.email)

    background_tasks.add_task(mail.send_otp_code, data.email, code)

    return OtpSendResponse(otp_token=otp_token, is_new_user=is_new_user)


@router.post("/otp-verify", response_model=Token)
@limiter.limit("10/minute")
def otp_verify(request: Request, data: OtpVerifyRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    email = data.email
    if not redeem_login_code(db, data.otp_token, email, data.code):
        raise HTTPException(status_code=401, detail="Invalid or expired OTP")

    if is_email_blocked(db, email):
        raise HTTPException(status_code=403, detail="This email address can't be used on Marketplace.aw")

    user = _find_user(db, email)
    if user is None:
        name = data.full_name or email.split("@")[0]
        country = country_for_ip(request.client.host if request.client else None)
        user = User(email=email, full_name=name, is_verified=True, signup_country=country)
        db.add(user)
        db.commit()
        db.refresh(user)
        background_tasks.add_task(mail.send_admin_new_user, user)
    else:
        if not user.is_active:
            raise HTTPException(status_code=403, detail="Account disabled")
        if not user.is_verified:
            user.is_verified = True
            db.commit()

    return Token(access_token=create_access_token(user.id))


# ── Me ─────────────────────────────────────────────────────────────────────────

@router.get("/me", response_model=UserMe)
def me(current_user: User = Depends(get_current_user)):
    from app.routers.users import own_profile  # users imports this module
    return own_profile(current_user)
