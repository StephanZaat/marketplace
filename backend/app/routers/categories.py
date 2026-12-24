from typing import List

from fastapi import APIRouter, Depends, Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.category_tree import children_by_parent
from app.database import get_db
from app.models.category import Category
from app.models.listing import Listing, ListingStatus
from app.resolve import obj_to_dict
from app.schemas.category import CategoryOut, CategoryTree

router = APIRouter(prefix="/categories", tags=["categories"])


def _visible(db: Session) -> list[Category]:
    """Categories shown publicly: not hidden, and no hidden ancestor."""
    all_cats = db.query(Category).order_by(Category.sort_order, Category.name).all()
    by_id = {c.id: c for c in all_cats}

    def shown(c: Category) -> bool:
        while c is not None:
            if c.is_hidden:
                return False
            c = by_id.get(c.parent_id) if c.parent_id else None
        return True

    return [c for c in all_cats if shown(c)]


# Loaded on every page and rarely changed: let browsers keep it for a few minutes.
_CACHE = "public, max-age=300"


def _to_dicts(cats: list[Category]) -> dict[int, dict]:
    public_ids = {c.id: c.public_id for c in cats}
    return {c.id: {**obj_to_dict(c), "id": c.public_id, "parent_id": public_ids.get(c.parent_id)} for c in cats}


@router.get("", response_model=List[CategoryOut])
def list_categories(response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = _CACHE
    return list(_to_dicts(_visible(db)).values())


@router.get("/tree", response_model=List[CategoryTree])
def category_tree(response: Response, db: Session = Depends(get_db)):
    """The visible categories nested, each with its number of active ads including subcategories."""
    response.headers["Cache-Control"] = _CACHE
    cats = _visible(db)
    children = children_by_parent(cats)
    counts = dict(
        db.query(Listing.category_id, func.count(Listing.id))
        .filter(Listing.status == ListingStatus.ACTIVE)
        .group_by(Listing.category_id)
        .all()
    )
    dicts = _to_dicts(cats)

    def node(cat: Category) -> dict:
        nested = [node(c) for c in children.get(cat.id, [])]
        total = counts.get(cat.id, 0) + sum(n["listing_count"] for n in nested)
        return {**dicts[cat.id], "children": nested, "listing_count": total}

    return [node(c) for c in children.get(None, [])]
