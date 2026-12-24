from datetime import datetime
from typing import Annotated, Optional
from pydantic import AfterValidator, BaseModel, BeforeValidator, EmailStr, Field

# Emails are case-insensitive: store and compare them lower-cased.
NormalizedEmail = Annotated[EmailStr, AfterValidator(lambda v: v.strip().lower())]


# An emptied text field means "not filled in", never an empty string.
_blank_as_none = BeforeValidator(lambda v: (v.strip() or None) if isinstance(v, str) else v)


class OtpSendRequest(BaseModel):
    email: NormalizedEmail
    frc_captcha_response: str | None = None


class OtpSendResponse(BaseModel):
    otp_token: str
    is_new_user: bool


class OtpVerifyRequest(BaseModel):
    email: NormalizedEmail
    code: str = Field(max_length=10)
    otp_token: str = Field(max_length=200)
    full_name: Annotated[Optional[Annotated[str, Field(max_length=100)]], _blank_as_none] = None


class UserUpdate(BaseModel):
    full_name: Annotated[Optional[Annotated[str, Field(max_length=100)]], _blank_as_none] = None
    bio: Annotated[Optional[Annotated[str, Field(max_length=1000)]], _blank_as_none] = None
    location: Annotated[Optional[Annotated[str, Field(max_length=200)]], _blank_as_none] = None
    phone: Annotated[Optional[Annotated[str, Field(max_length=30)]], _blank_as_none] = None
    whatsapp: Annotated[Optional[Annotated[str, Field(max_length=30)]], _blank_as_none] = None
    contact_method: Annotated[Optional[Annotated[str, Field(max_length=100)]], _blank_as_none] = None
    languages: Annotated[Optional[Annotated[str, Field(max_length=200)]], _blank_as_none] = None
    preferred_language: Annotated[Optional[Annotated[str, Field(max_length=5)]], _blank_as_none] = None


class UserPublic(BaseModel):
    id: str
    full_name: Optional[str] = None
    bio: Optional[str] = None
    location: Optional[str] = None
    avatar_url: Optional[str] = None
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    contact_method: Optional[str] = None
    languages: Optional[str] = None
    preferred_language: Optional[str] = None
    created_at: datetime
    avg_rating: Optional[float] = None
    rating_count: int = 0

    model_config = {"from_attributes": True}


class UserContact(UserPublic):
    """UserPublic extended with contact details for listing detail pages.
    Only fields the seller has explicitly enabled as contact methods are populated."""
    email: Optional[str] = None
    phone: Optional[str] = None


class UserMe(UserPublic):
    email: str
    phone: Optional[str] = None
    is_verified: bool


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
