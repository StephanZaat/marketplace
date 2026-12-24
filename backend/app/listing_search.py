"""The search filters shared by the ad list and the per-category counts."""
from typing import Annotated, Optional

from fastapi import Query
from sqlalchemy import func, or_, select

from app.models.listing import Listing, ListingCondition
from app.models.user import User

Price = Annotated[Optional[float], Query(ge=0, allow_inf_nan=False)]


class SearchFilters:
    """Use as a dependency: `filters: SearchFilters = Depends()`."""

    def __init__(
        self,
        q: Optional[str] = Query(None, max_length=200),
        min_price: Price = None,
        max_price: Price = None,
        condition: Optional[ListingCondition] = None,
        location: Optional[str] = Query(None, max_length=200),
    ):
        self.q, self.min_price, self.max_price = q, min_price, max_price
        self.condition, self.location = condition, location

    def apply(self, query):
        if self.q:
            query = query.filter(or_(Listing.title.icontains(self.q, autoescape=True),
                                     Listing.description.icontains(self.q, autoescape=True)))
        if self.min_price is not None:
            query = query.filter(Listing.price >= self.min_price)
        if self.max_price is not None:
            query = query.filter(Listing.price <= self.max_price)
        if self.condition:
            query = query.filter(Listing.condition == self.condition)
        if self.location:
            # Same rule as the card: the seller's location, else the ad's own (older ads).
            seller_location = select(User.location).where(User.id == Listing.seller_id).scalar_subquery()
            shown = func.coalesce(func.nullif(seller_location, ""), Listing.location)
            query = query.filter(shown.icontains(self.location, autoescape=True))
        return query
