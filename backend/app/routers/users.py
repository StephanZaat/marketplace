import logging

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.limiter import limiter
from app.models.user import User
from app.public_data import public_user, seller_ratings
from app.purge import purge_user
from app.resolve import obj_to_dict
from app.routers.auth import get_current_user
from app.schemas.user import UserMe, UserPublic, UserUpdate
from app.storage import delete_listing_image, resolve_image_url, save_avatar_image

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/users", tags=["users"])
settings = get_settings()


def own_profile(user: User) -> UserMe:
    """Everything a user may see about themselves."""
    return UserMe.model_validate({
        **obj_to_dict(user), "id": user.public_id, "avatar_url": resolve_image_url(user.avatar_url, settings),
    })


def _set_avatar(db: Session, user: User, key: str | None) -> UserMe:
    """Point the profile at the new photo first; only then drop the old file."""
    old, user.avatar_url = user.avatar_url, key
    db.commit()
    if old:
        try:
            delete_listing_image(old, settings)
        except Exception:
            logger.warning("Could not delete old avatar %s", old, exc_info=True)
    return own_profile(user)


@router.get("/{user_id}", response_model=UserPublic)
def get_user(user_id: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.public_id == user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return public_user(user, seller_ratings(db, [user.id]).get(user.id))


@router.patch("/me", response_model=UserMe)
def update_me(data: UserUpdate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(current_user, field, value)
    db.commit()
    return own_profile(current_user)


@router.delete("/me", status_code=204)
def delete_me(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Delete the account with its ads, photos, chats, favourites and ratings. Permanent."""
    purge_user(db, current_user, block_email=False)
    return Response(status_code=204)


@router.post("/me/avatar", response_model=UserMe)
@limiter.limit("20/hour")
def upload_avatar(request: Request, file: UploadFile = File(...), db: Session = Depends(get_db),
                  current_user: User = Depends(get_current_user)):
    return _set_avatar(db, current_user, save_avatar_image(file, current_user.public_id, settings))


@router.delete("/me/avatar", response_model=UserMe)
def delete_avatar(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return _set_avatar(db, current_user, None)
