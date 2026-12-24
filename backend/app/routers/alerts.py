from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.category_alert import CategoryAlert
from app.models.category import Category
from app.routers.auth import get_current_user
from app.models.user import User

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("/categories", response_model=List[str])
def get_category_alerts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return the list of category public IDs the current user has alerts for."""
    rows = db.query(Category.public_id).join(CategoryAlert, CategoryAlert.category_id == Category.id)
    return [pid for (pid,) in rows.filter(CategoryAlert.user_id == current_user.id)]


@router.put("/categories", response_model=List[str])
def set_category_alerts(
    category_ids: List[str],
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Replace the user's category alert subscriptions with the given list."""
    cats = db.query(Category).filter(Category.public_id.in_(category_ids)).all() if category_ids else []
    db.query(CategoryAlert).filter(CategoryAlert.user_id == current_user.id).delete()
    db.add_all(CategoryAlert(user_id=current_user.id, category_id=c.id) for c in cats)
    db.commit()
    return [c.public_id for c in cats]
