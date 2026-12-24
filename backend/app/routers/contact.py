from fastapi import APIRouter, BackgroundTasks, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field

from app import email as mail
from app.captcha import verify_captcha
from app.limiter import limiter

router = APIRouter(prefix="/contact", tags=["contact"])


class ContactForm(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    subject: str = Field(min_length=1, max_length=200)
    message: str = Field(min_length=1, max_length=5000)
    frc_captcha_response: str | None = None


@router.post("", status_code=202)
@limiter.limit("5/hour")
def submit_contact(request: Request, data: ContactForm, background_tasks: BackgroundTasks):
    if not verify_captcha(data.frc_captcha_response):
        raise HTTPException(status_code=400, detail="Captcha verification failed")
    background_tasks.add_task(
        mail.send_contact_form,
        name=data.name,
        email=data.email,
        subject=data.subject,
        message=data.message,
    )
    return {"detail": "Your message has been sent. We'll get back to you shortly."}
