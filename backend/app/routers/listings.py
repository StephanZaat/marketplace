from datetime import datetime, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, Request, UploadFile
from sqlalchemy import cast, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Session

from app import email as mail
from app.category_tree import children_by_parent, subtree_ids
from app.config import get_settings
from app.database import get_db
from app.geo import country_for_ip
from app.limiter import limiter
from app.listing_search import SearchFilters
from app.models.category import Category
from app.models.favorite import Favorite
from app.models.listing import PRIVATE_STATUSES, Listing, ListingStatus
from app.models.message import Conversation
from app.models.user import User
from app.pending_uploads import build_image_list, delete_images, unused_images
from app.public_data import public_listing, public_listings, public_user, seller_ratings
from app.resolve import obj_to_dict, resolve_public_id
from app.routers.auth import get_current_user, get_optional_user
from app.schemas.listing import ListingCreate, ListingDetail, ListingOut, ListingUpdate
from app.storage import _key_from_url, delete_listing_image, save_listing_image

router = APIRouter(prefix="/listings", tags=["listings"])

# Statuses a visitor can browse (reserved ads stay visible).
_BROWSABLE_STATUSES = (ListingStatus.ACTIVE, ListingStatus.RESERVED)
# Statuses a seller may move between themselves (reserve, mark sold, relist).
_SELLER_STATUSES = (ListingStatus.ACTIVE, ListingStatus.RESERVED, ListingStatus.SOLD)
settings = get_settings()


@router.get("/stats")
def get_stats(db: Session = Depends(get_db)):
    listing_count = db.query(func.count(Listing.id)).filter(
        Listing.status == ListingStatus.ACTIVE
    ).scalar()
    seller_count = db.query(func.count(func.distinct(Listing.seller_id))).filter(
        Listing.status == ListingStatus.ACTIVE
    ).scalar()
    sold_count = db.query(func.count(Listing.id)).filter(
        Listing.status == ListingStatus.SOLD
    ).scalar()
    # Round down to nearest 10, minimum 1 if any exist
    def round10(n: int) -> int:
        if n == 0:
            return 0
        rounded = (n // 10) * 10
        return rounded if rounded > 0 else n
    return {
        "active_listings": round10(listing_count),
        "active_sellers": round10(seller_count),
        "sold_listings": round10(sold_count),
    }


@router.get("/category-counts")
def category_counts(filters: SearchFilters = Depends(), db: Session = Depends(get_db)):
    """Return per-category listing counts for the given search filters (no category filter)."""
    query = filters.apply(
        db.query(Listing.category_id, func.count(Listing.id)).filter(Listing.status.in_(_BROWSABLE_STATUSES))
    )
    counts = dict(query.group_by(Listing.category_id).all())
    cats = db.query(Category).all()
    children = children_by_parent(cats)
    return {c.slug: sum(counts.get(i, 0) for i in subtree_ids(children, c.id)) for c in cats}


def _status_filter(status: Optional[str], seller: Optional[User], viewer: Optional[User]):
    """Active + reserved, or one status of one seller; private ones only for that seller."""
    if not (seller and status):
        return Listing.status.in_(_BROWSABLE_STATUSES)
    wanted = ListingStatus.__members__.get(status.upper(), ListingStatus.ACTIVE)
    if wanted in PRIVATE_STATUSES and (viewer is None or viewer.id != seller.id):
        wanted = ListingStatus.ACTIVE
    return Listing.status == wanted


@router.get("", response_model=List[ListingOut])
def list_listings(
    request: Request,
    filters: SearchFilters = Depends(),
    category: Optional[str] = None,
    seller_id: Optional[str] = None,
    status: Optional[str] = None,
    featured: bool = False,
    sort_by: Literal["price", "date", "views"] = "date",
    sort_dir: Literal["asc", "desc"] = "desc",
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    seller = db.query(User).filter(User.public_id == seller_id).first() if seller_id else None
    query = filters.apply(db.query(Listing).filter(_status_filter(status, seller, current_user)))
    if seller:
        query = query.filter(Listing.seller_id == seller.id)
    if featured:
        query = query.filter(Listing.is_featured.is_(True))
    if category:
        cats = db.query(Category).all()
        cat = next((c for c in cats if c.slug == category), None)
        if cat:
            query = query.filter(Listing.category_id.in_(subtree_ids(children_by_parent(cats), cat.id)))
    # Any query param starting with "attr_" filters on attributes.<key>
    for key, value in request.query_params.items():
        if key.startswith("attr_") and value:
            query = query.filter(cast(Listing.attributes, JSONB)[key.removeprefix("attr_")].astext == value)

    column = {"price": Listing.price, "views": Listing.view_count, "date": Listing.created_at}[sort_by]
    # The id breaks ties, so an ad can't show up on two pages or none.
    order = (column.asc(), Listing.id.asc()) if sort_dir == "asc" else (column.desc(), Listing.id.desc())
    return public_listings(db, query.order_by(*order).offset(skip).limit(limit).all())


@router.get("/{listing_id}", response_model=ListingDetail)
def get_listing(
    listing_id: str,
    no_track: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    is_owner = current_user is not None and current_user.id == listing.seller_id
    if listing.status in PRIVATE_STATUSES and not is_owner:
        raise HTTPException(status_code=404, detail="Listing not found")

    # Count non-owner views, unless the client says it already did
    if not no_track and not is_owner:
        # Keep updated_at: it is the seller's activity, which the 30-day expiry runs on.
        db.query(Listing).filter(Listing.id == listing.id).update(
            {Listing.view_count: func.coalesce(Listing.view_count, 0) + 1, Listing.updated_at: Listing.updated_at},
            synchronize_session=False,
        )
        db.commit()

    seller = db.get(User, listing.seller_id)
    category = db.get(Category, listing.category_id)
    parent = db.get(Category, category.parent_id) if category.parent_id else None
    cat_data = {**obj_to_dict(category), "id": category.public_id, "parent_id": parent.public_id if parent else None}
    if parent:
        cat_data["parent"] = {**obj_to_dict(parent), "id": parent.public_id}

    data = public_listing(db, listing)
    data["favorite_count"] = db.query(Favorite).filter(Favorite.listing_id == listing.id).count()
    data["seller"] = public_user(seller, seller_ratings(db, [seller.id]).get(seller.id))
    data["category"] = cat_data
    return ListingDetail.model_validate(data)


@router.post("", response_model=ListingOut, status_code=201)
@limiter.limit("20/hour")
def create_listing(
    request: Request,
    data: ListingCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Resolve category public_id to internal id
    cat = resolve_public_id(db, Category, data.category_id, "Category")
    if cat.is_hidden:
        raise HTTPException(status_code=400, detail="This category is not available")
    # Marketplace.aw is for Aruba: an untrusted seller posting from outside the
    # island is held for admin review. Foreign phone numbers or nationality
    # don't matter, and an unknown country (no GeoIP data) is never held.
    country = country_for_ip(request.client.host if request.client else None)
    held = not current_user.is_trusted and country is not None and country != "AW"
    images = build_image_list(db, current_user.id, data.images, [], settings)
    listing = Listing(
        **data.model_dump(exclude={"category_id", "images"}),
        category_id=cat.id,
        seller_id=current_user.id,
        images=images,
        created_country=country,
        status=ListingStatus.PENDING if held else ListingStatus.ACTIVE,
    )
    db.add(listing)
    db.commit()
    db.refresh(listing)

    if held:
        background_tasks.add_task(mail.send_listing_pending, current_user, listing)
        background_tasks.add_task(mail.send_listing_review_request, current_user, listing, country)
    else:
        background_tasks.add_task(mail.send_new_listing, current_user, listing, cat.name)
        background_tasks.add_task(mail.send_admin_new_listing, current_user, listing, cat.name)

    return public_listing(db, listing)


@router.patch("/{listing_id}", response_model=ListingOut)
def update_listing(
    listing_id: str,
    data: ListingUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    if listing.seller_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your listing")
    if data.status is not None and data.status != listing.status and not (
        listing.status in _SELLER_STATUSES and data.status in _SELLER_STATUSES
    ):
        # Pending (review), inactive (removed) and expired (use /renew) are
        # not the seller's to change.
        raise HTTPException(status_code=400, detail=f"Cannot change status from {listing.status.value} to {data.status.value}")

    update_data = data.model_dump(exclude_none=True, exclude={"sold_to_conversation_id", "category_id", "images"})
    for field, value in update_data.items():
        setattr(listing, field, value)

    old_images = list(listing.images or [])
    if data.images is not None:
        listing.images = build_image_list(db, current_user.id, data.images, listing.images or [], settings)

    # Resolve category_id if provided
    if data.category_id is not None:
        cat = resolve_public_id(db, Category, data.category_id, "Category")
        listing.category_id = cat.id

    if data.sold_to_conversation_id is not None:
        conv = resolve_public_id(db, Conversation, data.sold_to_conversation_id, "Conversation")
        if conv.listing_id != listing.id or conv.seller_id != current_user.id:
            raise HTTPException(status_code=400, detail="Invalid conversation for this listing")
        conv.is_sold_to = True

    db.commit()
    removed = unused_images(db, [img for img in old_images if img not in listing.images])
    if removed:
        background_tasks.add_task(delete_images, removed, settings)
    db.refresh(listing)
    return public_listing(db, listing)


@router.delete("/{listing_id}", status_code=204)
def delete_listing(
    listing_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    if listing.seller_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your listing")
    # Soft-delete: set status to INACTIVE (preserved for admin archive)
    listing.status = ListingStatus.INACTIVE
    db.commit()


@router.post("/{listing_id}/renew", response_model=ListingOut)
def renew_listing(
    listing_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Renew an active or expired listing, resetting the 30-day inactivity timer."""
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    if listing.seller_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your listing")
    if listing.status not in (ListingStatus.ACTIVE, ListingStatus.EXPIRED):
        raise HTTPException(status_code=400, detail="Only active or expired listings can be renewed")
    listing.status = ListingStatus.ACTIVE
    listing.updated_at = datetime.now(timezone.utc)
    listing.reminder_sent = False
    db.commit()
    db.refresh(listing)
    return public_listing(db, listing)


@router.post("/{listing_id}/images", response_model=ListingOut)
@limiter.limit("60/hour")
def upload_image(
    request: Request,
    listing_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    if listing.seller_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your listing")
    if len(listing.images) >= 10:
        raise HTTPException(status_code=400, detail="Maximum 10 images per listing")
    key = save_listing_image(file, listing.id, settings)
    listing.images = listing.images + [key]
    db.commit()
    db.refresh(listing)
    return public_listing(db, listing)


@router.delete("/{listing_id}/images", response_model=ListingOut)
def delete_image(
    listing_id: str,
    image_url: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    if listing.seller_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your listing")
    # Accept either a full URL or a relative key from the client
    key = _key_from_url(image_url, settings)
    # Find the matching stored entry (may be a full URL or relative key)
    match = next((img for img in listing.images if _key_from_url(img, settings) == key), None)
    if match is None:
        raise HTTPException(status_code=404, detail="Image not found")
    updated = list(listing.images)
    updated.remove(match)
    if match not in updated:
        delete_listing_image(key, settings)
    listing.images = updated
    db.commit()
    db.refresh(listing)
    return public_listing(db, listing)
