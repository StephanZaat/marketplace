"""Emailed login codes: issued, limited and redeemed on the server.

The browser only gets a random handle. It must never receive anything derived
from the code: with a million possible codes, any hash of it can be reversed
in under a second.
"""
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.login_code import LoginCode

MAX_ATTEMPTS = 5
_VALID_FOR = timedelta(minutes=10)
_KEEP_FOR = timedelta(days=1)
# (window, codes per address in that window). With MAX_ATTEMPTS this caps
# guessing at 50 of a million codes an hour, whatever IP addresses are used.
_LIMITS = ((timedelta(minutes=5), 5), (timedelta(hours=1), 10))


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _hash(value: str) -> str:
    return hmac.new(get_settings().secret_key.encode(), value.encode(), hashlib.sha256).hexdigest()


def _new_code() -> str:
    dev_code = os.environ.get("DEV_OTP_CODE")
    if dev_code and not get_settings().is_public_site:
        return dev_code
    return f"{secrets.randbelow(1_000_000):06d}"


def too_many_codes(db: Session, email: str) -> bool:
    return any(
        db.query(LoginCode).filter(LoginCode.email == email, LoginCode.created_at > _now() - window).count() >= limit
        for window, limit in _LIMITS
    )


def issue_login_code(db: Session, email: str) -> tuple[str, str]:
    """Store a new code for `email`. Returns (handle for the browser, code for the email)."""
    token, code = secrets.token_urlsafe(32), _new_code()
    db.add(LoginCode(token_hash=_hash(token), code_hash=_hash(f"{token}:{code}"), email=email))
    db.commit()
    return token, code


def redeem_login_code(db: Session, token: str, email: str, code: str) -> bool:
    """Whether `code` is right. Counts the attempt first, so parallel guesses can't
    get past the limit, and a code can be used only once."""
    row = db.execute(
        update(LoginCode)
        .where(
            LoginCode.token_hash == _hash(token),
            LoginCode.email == email,
            LoginCode.used_at.is_(None),
            LoginCode.attempts < MAX_ATTEMPTS,
            LoginCode.created_at > _now() - _VALID_FOR,
        )
        .values(attempts=LoginCode.attempts + 1)
        .returning(LoginCode.id, LoginCode.code_hash)
        .execution_options(synchronize_session=False)
    ).first()
    db.commit()
    if row is None or not hmac.compare_digest(row.code_hash, _hash(f"{token}:{code}")):
        return False
    claimed = db.execute(
        update(LoginCode)
        .where(LoginCode.id == row.id, LoginCode.used_at.is_(None))
        .values(used_at=_now())
        .execution_options(synchronize_session=False)
    ).rowcount
    db.commit()
    return claimed == 1


def prune_login_codes(db: Session) -> None:
    db.query(LoginCode).filter(LoginCode.created_at < _now() - _KEEP_FOR).delete(synchronize_session=False)
    db.commit()
