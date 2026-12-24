"""
Admin management endpoints: listings, users, reports, stats.
All endpoints require admin authentication.
"""
from typing import Annotated, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.geo import geoip_available
from app.models.listing import Listing, ListingStatus
from app.models.message import Conversation, Message
from app.models.report import Report
from app.models.user import User
from app.public_data import by_id
from app.resolve import resolve_public_id
from app.routers.admin_auth import get_current_admin
from app.routers.admin_listings import approve_pending
from app.storage import _thumb_key, resolve_image_url
from app.models.admin import Admin

router = APIRouter(prefix="/admin", tags=["admin"])
settings = get_settings()


def _name(user: User) -> str:
    return user.full_name or user.email


def _thumb_list(images) -> list[str]:
    """First image as a resolved thumbnail URL (stored keys are relative)."""
    return [resolve_image_url(_thumb_key(images[0]), settings)] if images else []


# -- Stats -------------------------------------------------------------------

@router.get("/stats")
def get_stats(
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
):
    return {
        "total_users": db.query(func.count(User.id)).scalar(),
        "active_users": db.query(func.count(User.id)).filter(User.is_active.is_(True)).scalar(),
        "total_listings": db.query(func.count(Listing.id)).scalar(),
        "active_listings": db.query(func.count(Listing.id)).filter(Listing.status == ListingStatus.ACTIVE).scalar(),
        "sold_listings": db.query(func.count(Listing.id)).filter(Listing.status == ListingStatus.SOLD).scalar(),
        "inactive_listings": db.query(func.count(Listing.id)).filter(Listing.status == ListingStatus.INACTIVE).scalar(),
        "pending_listings": db.query(func.count(Listing.id)).filter(Listing.status == ListingStatus.PENDING).scalar(),
        # False means the off-island review is silently off (no GeoIP database)
        "geoip_enabled": geoip_available(),
        "total_reports": db.query(func.count(Report.id)).scalar(),
    }


# -- Listings -----------------------------------------------------------------

@router.get("/listings")
def list_listings(
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
    status: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(25, le=100),
):
    query = db.query(Listing)
    if status:
        try:
            query = query.filter(Listing.status == ListingStatus(status))
        except ValueError:
            pass
    if q:
        query = query.filter(Listing.title.ilike(f"%{q}%"))
    total = query.count()
    listings = query.order_by(Listing.created_at.desc()).offset((page - 1) * limit).limit(limit).all()

    sellers = by_id(db, User, (l.seller_id for l in listings))

    result = []
    for l in listings:
        seller = sellers[l.seller_id]
        result.append({
            "id": l.public_id,
            "title": l.title,
            "price": str(l.price),
            "status": l.status.value,
            "condition": l.condition.value,
            "images": _thumb_list(l.images),
            "view_count": l.view_count,
            "created_at": l.created_at.isoformat(),
            "seller_id": seller.public_id,
            "seller_name": _name(seller),
            # Review context for pending listings
            "description": l.description if l.status == ListingStatus.PENDING else None,
            "created_country": l.created_country,
            "seller_email": seller.email,
            "seller_trusted": seller.is_trusted,
            "is_featured": l.is_featured,
        })
    return {"total": total, "page": page, "items": result}


class ListingStatusUpdate(BaseModel):
    status: str


@router.patch("/listings/{listing_id}")
def update_listing_status(
    listing_id: str,
    body: ListingStatusUpdate,
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    try:
        listing.status = ListingStatus(body.status)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid status: {body.status}") from None
    db.commit()
    return {"id": listing.public_id, "status": listing.status.value}


@router.post("/listings/{listing_id}/approve")
def approve_listing(
    listing_id: str,
    background_tasks: BackgroundTasks,
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
):
    """Publish a pending listing and trust its seller, so later listings skip review."""
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    approve_pending(db, listing, background_tasks)
    db.commit()
    return {"id": listing.public_id, "status": listing.status.value}


# -- Users -------------------------------------------------------------------

@router.get("/users")
def list_users(
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
    q: Optional[str] = Query(None),
    status: Optional[str] = Query(None, pattern="^(active|suspended)$"),
    page: int = Query(1, ge=1),
    limit: int = Query(25, le=100),
):
    query = db.query(User)
    if status:
        query = query.filter(User.is_active == (status == "active"))
    if q:
        query = query.filter(
            User.full_name.ilike(f"%{q}%") | User.email.ilike(f"%{q}%")
        )
    total = query.count()
    users = query.order_by(User.created_at.desc()).offset((page - 1) * limit).limit(limit).all()

    listing_counts = dict(db.query(Listing.seller_id, func.count(Listing.id)).filter(
        Listing.seller_id.in_([u.id for u in users]), Listing.status != ListingStatus.INACTIVE,
    ).group_by(Listing.seller_id).all())

    result = []
    for u in users:
        result.append({
            "id": u.public_id,
            "email": u.email,
            "full_name": u.full_name,
            "location": u.location,
            "avatar_url": resolve_image_url(u.avatar_url, settings),
            "is_active": u.is_active,
            "is_verified": u.is_verified,
            "is_trusted": u.is_trusted,
            "signup_country": u.signup_country,
            "created_at": u.created_at.isoformat(),
            "listing_count": listing_counts.get(u.id, 0),
        })
    return {"total": total, "page": page, "items": result}


class UserActiveUpdate(BaseModel):
    is_active: bool


@router.patch("/users/{user_id}")
def update_user(
    user_id: str,
    body: UserActiveUpdate,
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
):
    user = resolve_public_id(db, User, user_id, "User")
    user.is_active = body.is_active
    if not body.is_active:
        # Take a banned seller's listings down with them; reactivating the
        # account deliberately doesn't bring them back.
        db.query(Listing).filter(
            Listing.seller_id == user.id,
            Listing.status.in_([ListingStatus.ACTIVE, ListingStatus.RESERVED, ListingStatus.PENDING]),
        ).update({Listing.status: ListingStatus.INACTIVE}, synchronize_session=False)
    db.commit()
    return {"id": user.public_id, "is_active": user.is_active}


# -- Reports -----------------------------------------------------------------

@router.get("/reports")
def list_reports(
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
    page: int = Query(1, ge=1),
    limit: int = Query(25, le=100),
):
    total = db.query(func.count(Report.id)).scalar()
    reports = (
        db.query(Report)
        .order_by(Report.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    listings = by_id(db, Listing, (r.listing_id for r in reports))
    reporters = by_id(db, User, (r.reporter_id for r in reports if r.reporter_id))

    result = []
    for r in reports:
        listing, reporter = listings.get(r.listing_id), reporters.get(r.reporter_id)
        result.append({
            "id": r.id,
            "reason": r.reason,
            "details": r.details,
            "created_at": r.created_at.isoformat(),
            "listing": {
                "id": listing.public_id,
                "title": listing.title,
                "status": listing.status.value,
                "images": _thumb_list(listing.images),
            } if listing else None,
            "reporter_name": _name(reporter) if reporter else None,
        })
    return {"total": total, "page": page, "items": result}


# -- Messages ----------------------------------------------------------------

@router.get("/messages")
def list_conversations(
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
    q: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(25, le=100),
):
    query = db.query(Conversation)
    if q:
        people = select(User.id).where(or_(User.full_name.icontains(q, autoescape=True), User.email.icontains(q, autoescape=True)))
        ads = select(Listing.id).where(Listing.title.icontains(q, autoescape=True))
        query = query.filter(or_(
            Conversation.buyer_id.in_(people), Conversation.seller_id.in_(people), Conversation.listing_id.in_(ads),
        ))
    total = query.count()
    convs = query.order_by(Conversation.updated_at.desc()).offset((page - 1) * limit).limit(limit).all()

    listings = by_id(db, Listing, (c.listing_id for c in convs))
    users = by_id(db, User, [uid for c in convs for uid in (c.buyer_id, c.seller_id)])
    conv_ids = [c.id for c in convs]
    counts = dict(db.query(Message.conversation_id, func.count(Message.id))
                  .filter(Message.conversation_id.in_(conv_ids)).group_by(Message.conversation_id).all())
    last = {m.conversation_id: m.body for m in db.query(Message).filter(Message.id.in_(
        select(func.max(Message.id)).where(Message.conversation_id.in_(conv_ids)).group_by(Message.conversation_id)))}

    return {"total": total, "page": page, "items": [{
        "id": c.public_id,
        "listing": {
            "id": listings[c.listing_id].public_id,
            "title": listings[c.listing_id].title,
            "images": _thumb_list(listings[c.listing_id].images),
        },
        "buyer_name": _name(users[c.buyer_id]),
        "seller_name": _name(users[c.seller_id]),
        "message_count": counts.get(c.id, 0),
        "last_message": last[c.id][:120] if c.id in last else None,
        "updated_at": c.updated_at.isoformat(),
    } for c in convs]}


@router.get("/messages/{conversation_id}")
def get_conversation_messages(
    conversation_id: str,
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
):
    conv = resolve_public_id(db, Conversation, conversation_id, "Conversation")

    messages = db.query(Message).filter(Message.conversation_id == conv.id).order_by(Message.created_at).all()
    senders = by_id(db, User, (m.sender_id for m in messages))
    return [{
        "id": m.id,
        "body": m.body,
        "sender_name": _name(senders[m.sender_id]),
        "is_read": m.is_read,
        "created_at": m.created_at.isoformat(),
    } for m in messages]


@router.delete("/reports/{report_id}")
def dismiss_report(
    report_id: int,
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    db.delete(report)
    db.commit()
    return {"detail": "Report dismissed"}


@router.post("/reports/{report_id}/action")
def action_report(
    report_id: int,
    _admin: Annotated[Admin, Depends(get_current_admin)],
    db: Session = Depends(get_db),
):
    """Deactivate the reported listing and dismiss the report."""
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    listing = db.query(Listing).filter(Listing.id == report.listing_id).first()
    if listing:
        listing.status = ListingStatus.INACTIVE
    db.delete(report)
    db.commit()
    return {"detail": "Listing deactivated and report dismissed"}
