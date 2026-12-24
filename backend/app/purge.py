"""Permanently remove a user and everything they created, and photos of ads removed long ago."""
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models.blocked_email import BlockedEmail
from app.models.category_alert import CategoryAlert
from app.models.favorite import Favorite
from app.models.listing import Listing, ListingStatus
from app.models.login_code import LoginCode
from app.models.message import Conversation, Message
from app.models.rating import Rating
from app.models.report import Report
from app.models.user import User
from app.pending_uploads import delete_images, take_user_uploads, unused_images

logger = logging.getLogger(__name__)

_REMOVED_AD_PHOTOS_KEPT = timedelta(days=90)


def purge_user(db: Session, user: User, reason: str | None = None, block_email: bool = True) -> dict:
    """Delete the user's listings, photos, conversations, favorites, ratings and
    alerts, then the user, and (unless they left themselves) block their email
    from signing up again.

    Database rows go in one transaction; photos are removed from storage only
    after it commits (best effort; a failed delete leaves an orphaned file,
    never a dangling row).
    """
    user_id = user.id
    listing_ids = [lid for (lid,) in db.query(Listing.id).filter(Listing.seller_id == user.id)]
    images = [img for (imgs,) in db.query(Listing.images).filter(Listing.seller_id == user.id) for img in (imgs or [])]
    if user.avatar_url:
        images.append(user.avatar_url)

    conv_ids = [cid for (cid,) in db.query(Conversation.id).filter(or_(
        Conversation.buyer_id == user.id,
        Conversation.seller_id == user.id,
        Conversation.listing_id.in_(listing_ids),
    ))]

    counts = {
        "listings": len(listing_ids),
        "conversations": len(conv_ids),
        "images": len(images),
    }
    db.query(Message).filter(Message.conversation_id.in_(conv_ids)).delete(synchronize_session=False)
    db.query(Conversation).filter(Conversation.id.in_(conv_ids)).delete(synchronize_session=False)
    db.query(Favorite).filter(or_(Favorite.user_id == user.id, Favorite.listing_id.in_(listing_ids))).delete(synchronize_session=False)
    db.query(Rating).filter(or_(
        Rating.rater_id == user.id, Rating.ratee_id == user.id, Rating.listing_id.in_(listing_ids),
    )).delete(synchronize_session=False)
    db.query(Report).filter(Report.listing_id.in_(listing_ids)).delete(synchronize_session=False)
    db.query(Report).filter(Report.reporter_id == user.id).update({Report.reporter_id: None}, synchronize_session=False)
    db.query(LoginCode).filter(LoginCode.email == user.email.strip().lower()).delete(synchronize_session=False)
    db.query(CategoryAlert).filter(CategoryAlert.user_id == user.id).delete(synchronize_session=False)
    db.query(Listing).filter(Listing.id.in_(listing_ids)).delete(synchronize_session=False)
    uploads = take_user_uploads(db, user.id)  # unattached photos: FK to the user

    email = user.email.strip().lower()
    # A case-twin account (legacy data) still uses this address: don't lock it out.
    shared = db.query(User.id).filter(func.lower(User.email) == email, User.id != user.id).first()
    if block_email and not shared and not db.query(BlockedEmail.id).filter(BlockedEmail.email == email).first():
        db.add(BlockedEmail(email=email, reason=(reason or "purged by admin")[:200]))
    db.delete(user)
    db.commit()

    images = unused_images(db, images) + uploads
    counts["images"] = len(images)
    delete_images(images, get_settings())
    logger.info("Purged user %d: %s", user_id, counts)
    return counts


def prune_removed_ad_photos(settings) -> int:
    """Photos of ads that were deleted or taken down 90 days ago. The ad itself stays for the admin."""
    db = SessionLocal()
    try:
        cutoff = datetime.now(timezone.utc) - _REMOVED_AD_PHOTOS_KEPT
        old = db.query(Listing.id, Listing.images).filter(
            Listing.status == ListingStatus.INACTIVE, Listing.updated_at < cutoff,
        ).all()
        images = {listing_id: imgs for listing_id, imgs in old if imgs}
        if not images:
            return 0
        # Status again: an admin may have put the ad back meanwhile.
        cleared = db.execute(
            update(Listing)
            .where(Listing.id.in_(images), Listing.status == ListingStatus.INACTIVE)
            .values(images=[], updated_at=Listing.updated_at)
            .returning(Listing.id)
        ).scalars().all()
        db.commit()
        keys = unused_images(db, [img for listing_id in cleared for img in images[listing_id]])
    finally:
        db.close()
    delete_images(keys, settings)
    logger.info("Removed %d photos of %d ads taken down over 90 days ago", len(keys), len(cleared))
    return len(keys)
