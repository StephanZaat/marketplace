from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app import email as mail
from app.database import get_db
from app.limiter import limiter
from app.models.listing import Listing, ListingStatus
from app.models.message import Conversation, Message
from app.models.user import User
from app.public_data import by_id, public_listings, public_user
from app.resolve import resolve_public_id
from app.routers.auth import get_current_user
from app.schemas.message import ConversationDetail, MessageCreate, MessageOut

router = APIRouter(prefix="/messages", tags=["messages"])


def _get_conversation_or_404(conv_public_id: str, user_id: int, db: Session) -> Conversation:
    conv = db.query(Conversation).filter(Conversation.public_id == conv_public_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conv.buyer_id != user_id and conv.seller_id != user_id:
        raise HTTPException(status_code=403, detail="Not part of this conversation")
    return conv


def _message_dict(msg: Message, conv: Conversation, sender: User) -> dict:
    return {
        "id": msg.id, "conversation_id": conv.public_id, "sender_id": sender.public_id,
        "body": msg.body, "is_read": msg.is_read, "created_at": msg.created_at,
    }


def _conversation_details(db: Session, convs: list[Conversation], viewer_id: int) -> list[dict]:
    """Conversations with ad, people and messages, in a fixed number of queries."""
    if not convs:
        return []
    listings = by_id(db, Listing, (c.listing_id for c in convs))
    cards = dict(zip(listings, public_listings(db, list(listings.values()))))
    users = by_id(db, User, [uid for c in convs for uid in (c.buyer_id, c.seller_id)])
    messages: dict[int, list[Message]] = {c.id: [] for c in convs}
    for m in (db.query(Message).filter(Message.conversation_id.in_(messages))
              .order_by(Message.created_at, Message.id)):
        messages[m.conversation_id].append(m)
    return [{
        "id": c.public_id,
        "listing_id": cards[c.listing_id]["id"],
        "buyer_id": users[c.buyer_id].public_id,
        "seller_id": users[c.seller_id].public_id,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
        "listing": cards[c.listing_id],
        "buyer": public_user(users[c.buyer_id]),
        "seller": public_user(users[c.seller_id]),
        "messages": [_message_dict(m, c, users[m.sender_id]) for m in messages[c.id]],
        "unread_count": sum(not m.is_read and m.sender_id != viewer_id for m in messages[c.id]),
    } for c in convs]


def _notify(background_tasks: BackgroundTasks, recipient: User, sender: User, listing: Listing,
            conv: Conversation, body: str) -> None:
    if not recipient.is_active:
        return
    background_tasks.add_task(
        mail.send_new_message,
        recipient_email=recipient.email,
        recipient_name=recipient.full_name or recipient.email,
        # Never fall back to the sender's email address: they didn't share it.
        sender_name=sender.full_name or "Someone",
        listing_title=listing.title,
        message_body=body,
        conversation_id=conv.public_id,
    )


@router.get("/unread")
def unread_count(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    count = db.query(Message).filter(
        Message.sender_id != current_user.id,
        Message.is_read.is_(False),
        Message.conversation_id.in_(
            db.query(Conversation.id).filter(
                (Conversation.buyer_id == current_user.id) | (Conversation.seller_id == current_user.id)
            )
        ),
    ).count()
    return {"count": count}


@router.get("", response_model=List[ConversationDetail])
def list_conversations(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    convs = db.query(Conversation).filter(
        (Conversation.buyer_id == current_user.id) | (Conversation.seller_id == current_user.id)
    ).order_by(Conversation.updated_at.desc()).all()
    return _conversation_details(db, convs, current_user.id)


@router.post("/start/{listing_id}", response_model=ConversationDetail, status_code=201)
@limiter.limit("20/hour")
def start_conversation(
    request: Request,
    listing_id: str,
    data: MessageCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    if listing.seller_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot message yourself")

    # Reuse existing conversation if it exists
    conv = db.query(Conversation).filter(
        Conversation.listing_id == listing.id,
        Conversation.buyer_id == current_user.id,
    ).first()
    if not conv:
        if listing.status not in (ListingStatus.ACTIVE, ListingStatus.RESERVED):
            raise HTTPException(status_code=400, detail="This item is no longer available")
        conv = Conversation(listing_id=listing.id, buyer_id=current_user.id, seller_id=listing.seller_id)
        db.add(conv)
        db.flush()

    db.add(Message(conversation_id=conv.id, sender_id=current_user.id, body=data.body))
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()

    _notify(background_tasks, db.get(User, conv.seller_id), current_user, listing, conv, data.body)
    return _conversation_details(db, [conv], current_user.id)[0]


@router.get("/{conv_id}", response_model=ConversationDetail)
def get_conversation(conv_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    conv = _get_conversation_or_404(conv_id, current_user.id, db)
    db.query(Message).filter(
        Message.conversation_id == conv.id,
        Message.sender_id != current_user.id,
        Message.is_read.is_(False),
    ).update({"is_read": True})
    db.commit()
    return _conversation_details(db, [conv], current_user.id)[0]


@router.post("/{conv_id}", response_model=MessageOut, status_code=201)
@limiter.limit("120/hour")
def send_message(
    request: Request,
    conv_id: str,
    data: MessageCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conv = _get_conversation_or_404(conv_id, current_user.id, db)
    msg = Message(conversation_id=conv.id, sender_id=current_user.id, body=data.body)
    db.add(msg)
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()

    other = db.get(User, conv.seller_id if current_user.id == conv.buyer_id else conv.buyer_id)
    _notify(background_tasks, other, current_user, db.get(Listing, conv.listing_id), conv, data.body)
    return _message_dict(msg, conv, current_user)


@router.get("/by-listing/{listing_id}")
def conversations_for_listing(
    listing_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return all conversations for a listing the current user owns."""
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    if listing.seller_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your listing")
    convs = db.query(Conversation).filter(Conversation.listing_id == listing.id).order_by(Conversation.updated_at.desc()).all()
    buyers = by_id(db, User, (c.buyer_id for c in convs))
    return [{
        "conversation_id": c.public_id,
        "buyer_id": buyers[c.buyer_id].public_id,
        "buyer_name": buyers[c.buyer_id].full_name,
    } for c in convs]
