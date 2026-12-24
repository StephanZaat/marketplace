from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db
from app.models.favorite import Favorite
from app.models.listing import PRIVATE_STATUSES, Listing
from app.models.user import User
from app.public_data import public_listings
from app.resolve import resolve_public_id
from app.routers.auth import get_current_user
from app.schemas.listing import ListingOut

router = APIRouter(prefix="/favorites", tags=["favorites"])


@router.get("", response_model=List[ListingOut])
def list_favorites(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = (
        db.query(Listing)
        .join(Favorite, Favorite.listing_id == Listing.id)
        .filter(Favorite.user_id == current_user.id, Listing.status.notin_(PRIVATE_STATUSES))
        .order_by(Favorite.created_at.desc())
        .all()
    )
    return public_listings(db, rows)


@router.post("/{listing_id}", status_code=201)
def add_favorite(listing_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    if listing.seller_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot favorite your own listing")
    if listing.status in PRIVATE_STATUSES:
        raise HTTPException(status_code=404, detail="Listing not found")
    fav = Favorite(user_id=current_user.id, listing_id=listing.id)
    db.add(fav)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # already favorited -- treat as no-op
    return {"favorited": True}


@router.delete("/{listing_id}", status_code=200)
def remove_favorite(listing_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    db.query(Favorite).filter(
        Favorite.user_id == current_user.id,
        Favorite.listing_id == listing.id,
    ).delete()
    db.commit()
    return {"favorited": False}
