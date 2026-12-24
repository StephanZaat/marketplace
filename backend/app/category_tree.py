"""Walking the category tree (small enough to load whole)."""
from app.models.category import Category


def children_by_parent(cats: list[Category]) -> dict[int | None, list[Category]]:
    children: dict[int | None, list[Category]] = {}
    for c in cats:
        children.setdefault(c.parent_id, []).append(c)
    return children


def subtree_ids(children: dict[int | None, list[Category]], cat_id: int) -> list[int]:
    """`cat_id` and all its descendants."""
    ids, stack = [], [cat_id]
    while stack:
        cid = stack.pop()
        ids.append(cid)
        stack.extend(c.id for c in children.get(cid, []))
    return ids
