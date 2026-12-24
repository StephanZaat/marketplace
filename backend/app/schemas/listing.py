from datetime import datetime
from decimal import Decimal
from typing import Annotated, Any, Dict, List, Optional

from pydantic import AfterValidator, BaseModel, Field

from app.models.listing import ListingCondition, ListingStatus
from app.schemas.user import UserContact
from app.schemas.category import CategoryOut


# Fits the NUMERIC(10, 2) column
Price = Annotated[Decimal, Field(ge=0, lt=100_000_000, allow_inf_nan=False)]


def _small_and_flat(attrs: dict) -> dict:
    """Category fields are short single values; don't store arbitrary documents."""
    if len(attrs) > 40:
        raise ValueError("Too many attributes")
    for key, value in attrs.items():
        if len(key) > 100 or not isinstance(value, (str, int, float, bool, type(None))) or len(str(value)) > 500:
            raise ValueError("Attributes must be short single values")
    return attrs


Attributes = Annotated[Dict[str, Any], AfterValidator(_small_and_flat)]


class ListingCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(..., min_length=1, max_length=5000)
    price: Price
    is_negotiable: bool = False
    condition: ListingCondition = ListingCondition.GOOD
    category_id: str
    location: Optional[str] = Field(None, max_length=200)
    contact_method: Optional[str] = Field(None, max_length=100)
    attributes: Attributes = {}
    # Ordered keys from POST /api/uploads (length checked in the router: 400, not 422)
    images: List[str] = []


class ListingUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = Field(None, min_length=1, max_length=5000)
    price: Optional[Price] = None
    is_negotiable: Optional[bool] = None
    condition: Optional[ListingCondition] = None
    status: Optional[ListingStatus] = None
    category_id: Optional[str] = None
    location: Optional[str] = Field(None, max_length=200)
    contact_method: Optional[str] = Field(None, max_length=100)
    attributes: Optional[Attributes] = None
    images: Optional[List[str]] = None
    sold_to_conversation_id: Optional[str] = None


class ListingOut(BaseModel):
    id: str
    title: str
    description: str
    price: Decimal
    is_negotiable: bool
    condition: ListingCondition
    status: ListingStatus
    seller_id: str
    category_id: str
    location: Optional[str] = None
    contact_method: Optional[str] = None
    images: List[str]
    thumbnail: Optional[str] = None
    thumbnails: List[str] = []  # one per photo, same order as images
    attributes: Dict[str, Any]
    view_count: int
    created_at: datetime
    updated_at: datetime

    # Denormalised fields populated by the list endpoint (avoids N+1 queries)
    seller_location: Optional[str] = None
    seller_languages: Optional[str] = None
    seller_avg_rating: Optional[float] = None
    category_icon: Optional[str] = None
    category_name: Optional[str] = None
    category_name_es: Optional[str] = None

    model_config = {"from_attributes": True}


class ListingDetail(ListingOut):
    seller: UserContact
    category: CategoryOut
    favorite_count: int = 0
