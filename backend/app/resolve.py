from fastapi import HTTPException
from sqlalchemy.orm import Session


def resolve_public_id(db: Session, model, public_id: str, label: str = "Resource"):
    """Look up a model instance by public_id. Raise 404 if not found."""
    obj = db.query(model).filter(model.public_id == public_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail=f"{label} not found")
    return obj


# ── Bulk public_id lookup caches ─────────────────────────────────────────────

def _build_pid_map(db: Session, model, internal_ids: set[int]) -> dict[int, str]:
    """Given a set of internal integer IDs, return {internal_id: public_id}."""
    if not internal_ids:
        return {}
    rows = db.query(model.id, model.public_id).filter(model.id.in_(internal_ids)).all()
    return {row.id: row.public_id for row in rows}


def obj_to_dict(obj) -> dict:
    """Convert an ORM object to a dict of its column values."""
    return {c.key: getattr(obj, c.key) for c in obj.__table__.columns}
