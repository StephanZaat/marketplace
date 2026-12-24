"""What the public API may show of users and ads, in one place.

Lookups are done in bulk: cost doesn't grow with the number of rows.
"""
from typing import Iterable

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.category import Category
from app.models.listing import Listing
from app.models.rating import Rating
from app.models.user import User
from app.resolve import obj_to_dict
from app.storage import resolve_image_url, resolve_listing_images

_PROFILE_FIELDS = ("full_name", "bio", "location", "contact_method", "languages", "preferred_language", "created_at")
_CONTACT_FIELDS = ("email", "phone", "whatsapp")


def seller_ratings(db: Session, user_ids: Iterable[int]) -> dict[int, tuple[float, int]]:
    """{user id: (average, count)} of the ratings received as a seller."""
    score = (Rating.score_description + Rating.score_communication + Rating.score_exchange) / 3.0
    rows = (
        db.query(Rating.ratee_id, func.avg(score), func.count(Rating.id))
        .filter(Rating.ratee_id.in_(set(user_ids)), Rating.role == "buyer_rating_seller")
        .group_by(Rating.ratee_id)
    )
    return {uid: (round(float(avg), 1), n) for uid, avg, n in rows}


def public_user(user: User, rating: tuple[float, int] | None = None) -> dict:
    """A user as others may see them: only the contact details they chose to publish."""
    shown = {m.strip() for m in (user.contact_method or "").split(",")}
    avg_rating, rating_count = rating or (None, 0)
    return {
        "id": user.public_id,
        **{f: getattr(user, f) for f in _PROFILE_FIELDS},
        **{f: getattr(user, f) if f in shown else None for f in _CONTACT_FIELDS},
        "avatar_url": resolve_image_url(user.avatar_url, get_settings()),
        "avg_rating": avg_rating,
        "rating_count": rating_count,
    }


def by_id(db: Session, model, ids: Iterable[int]) -> dict[int, object]:
    ids = set(ids)
    return {o.id: o for o in db.query(model).filter(model.id.in_(ids))} if ids else {}


def public_listings(db: Session, listings: list[Listing]) -> list[dict]:
    """Ads as shown on cards: public ids, image URLs, seller location and rating, category."""
    sellers = by_id(db, User, (l.seller_id for l in listings))
    cats = by_id(db, Category, (l.category_id for l in listings))
    ratings = seller_ratings(db, sellers) if sellers else {}
    settings = get_settings()
    result = []
    for l in listings:
        seller, cat = sellers[l.seller_id], cats[l.category_id]
        d = obj_to_dict(l)
        d["id"] = d.pop("public_id")
        d["seller_id"] = seller.public_id
        d["category_id"] = cat.public_id
        d["seller_location"] = seller.location
        d["seller_languages"] = seller.languages
        d["seller_avg_rating"] = ratings.get(seller.id, (None, 0))[0]
        d["category_icon"] = cat.icon
        d["category_name"] = cat.name
        d["category_name_es"] = cat.name_es
        resolve_listing_images(d, settings)
        result.append(d)
    return result


def public_listing(db: Session, listing: Listing) -> dict:
    return public_listings(db, [listing])[0]
