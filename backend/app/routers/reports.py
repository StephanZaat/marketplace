from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.limiter import limiter
from app.models.listing import PRIVATE_STATUSES, Listing
from app.models.report import Report
from app.models.user import User
from app.resolve import resolve_public_id
from app.routers.auth import get_optional_user

router = APIRouter(prefix="/reports", tags=["reports"])

class ReportCreate(BaseModel):
    reason: Literal["spam", "offensive", "scam", "wrong_category", "already_sold", "other"]
    details: Optional[str] = Field(None, max_length=2000)


@router.post("/listings/{listing_id}", status_code=201)
@limiter.limit("10/hour")
def report_listing(
    request: Request,
    listing_id: str,
    data: ReportCreate,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    listing = resolve_public_id(db, Listing, listing_id, "Listing")
    if listing.status in PRIVATE_STATUSES:
        raise HTTPException(status_code=404, detail="Listing not found")

    report = Report(
        listing_id=listing.id,
        reporter_id=current_user.id if current_user else None,
        reason=data.reason,
        details=data.details,
    )
    db.add(report)
    db.commit()
    return {"message": "Report submitted. Thank you."}
