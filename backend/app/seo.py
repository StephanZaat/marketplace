"""Crawler-facing pages and the sitemap.

nginx sends known bots to /api/prerender instead of the React app. The page
served here must carry the same content a visitor sees (listings, categories,
links), not just meta tags: Google ranks what it reads, and an empty shell
with one self-link gives it nothing to crawl past the homepage.
"""
import json
import re
from datetime import datetime
from html import escape

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import HTMLResponse, Response
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.category import Category
from app.models.listing import Listing, ListingStatus
from app.routers.categories import _visible
from app.storage import _thumb_key, resolve_image_url

router = APIRouter(tags=["seo"])

SITE_NAME = "Marketplace.aw"
HOME_TITLE = "Marketplace.aw — Second Hand & New in Aruba | Buy and Sell Locally"
HOME_DESC = (
    "Aruba's local marketplace for second-hand and new items: cars, furniture, "
    "electronics, boats and more. Free to post, deal directly with sellers on the island."
)
HOME_LIMIT = 24
CATEGORY_LIMIT = 60
ALL_LIMIT = 100

CONDITION_LABELS = {
    "new": "New", "like_new": "Like new", "good": "Good", "fair": "Fair", "poor": "Poor",
}
# SOLD/EXPIRED pages stay reachable for visitors but drop out of the index;
# pending (review) and removed listings don't exist publicly at all.
_GONE = {ListingStatus.INACTIVE, ListingStatus.PENDING}
_NOINDEX = {ListingStatus.SOLD, ListingStatus.EXPIRED}


def _base() -> str:
    return (get_settings().site_url or "https://marketplace.aw").rstrip("/")


class CategoryIndex:
    """Visible categories with active-listing counts rolled up to ancestors."""

    def __init__(self, db: Session):
        self.cats = _visible(db)
        self.by_id = {c.id: c for c in self.cats}
        self.by_slug = {c.slug: c for c in self.cats}
        self.children: dict[int | None, list[Category]] = {}
        for c in self.cats:
            self.children.setdefault(c.parent_id, []).append(c)
        rows = (
            db.query(Listing.category_id, Listing.updated_at)
            .filter(Listing.status == ListingStatus.ACTIVE)
            .all()
        )
        self.count: dict[int, int] = {}
        self.lastmod: dict[int, datetime] = {}
        for cat_id, updated in rows:
            c = self.by_id.get(cat_id)
            while c is not None:
                self.count[c.id] = self.count.get(c.id, 0) + 1
                if updated and (c.id not in self.lastmod or updated > self.lastmod[c.id]):
                    self.lastmod[c.id] = updated
                c = self.by_id.get(c.parent_id) if c.parent_id else None

    def subtree_ids(self, cat: Category) -> list[int]:
        ids, stack = [], [cat]
        while stack:
            c = stack.pop()
            ids.append(c.id)
            stack.extend(self.children.get(c.id, []))
        return ids

    def path(self, cat: Category) -> list[Category]:
        out, c = [], cat
        while c is not None:
            out.append(c)
            c = self.by_id.get(c.parent_id) if c.parent_id else None
        return out[::-1]

    def non_empty_children(self, parent_id: int | None) -> list[Category]:
        return [c for c in self.children.get(parent_id, []) if self.count.get(c.id)]


def _price(listing: Listing) -> str:
    return f"AWG {listing.price:,.0f}" if listing.price == int(listing.price) else f"AWG {listing.price:,.2f}"


def _thumb(listing: Listing) -> str | None:
    if not listing.images:
        return None
    return resolve_image_url(_thumb_key(listing.images[0]), get_settings())


def _listing_cards(listings: list[Listing]) -> str:
    if not listings:
        return "<p>No listings here yet. Be the first to post one.</p>"
    items = []
    for l in listings:
        thumb = _thumb(l)
        img = f'<img src="{escape(thumb)}" alt="{escape(l.title)}" width="200" loading="lazy">' if thumb else ""
        items.append(
            f'<li><a href="/listings/{l.public_id}">{img}<span>{escape(l.title)}</span></a> '
            f"<strong>{_price(l)}</strong></li>"
        )
    return "<ul>" + "".join(items) + "</ul>"


def _category_links(idx: CategoryIndex, cats: list[Category]) -> str:
    if not cats:
        return ""
    links = "".join(
        f'<li><a href="/c/{escape(c.slug)}">{escape(c.name)}</a> ({idx.count.get(c.id, 0)})</li>' for c in cats
    )
    return f"<ul>{links}</ul>"


def _active(db: Session, cat_ids: list[int] | None, limit: int) -> list[Listing]:
    q = db.query(Listing).filter(Listing.status == ListingStatus.ACTIVE)
    if cat_ids is not None:
        q = q.filter(Listing.category_id.in_(cat_ids))
    return q.order_by(Listing.updated_at.desc()).limit(limit).all()


def _safe_json(data: dict) -> str:
    """JSON for inside <script>: seller text must not be able to close the tag."""
    return json.dumps(data).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


def _page(path: str, title: str, desc: str, body: str, *, image: str | None = None, og_type: str = "website",
          json_ld: dict | None = None, noindex: bool = False, status: int = 200) -> HTMLResponse:
    base = _base()
    url = f"{base}{path}"
    image = image or f"{base}/og-image.jpg"
    t, d, img = escape(title), escape(desc), escape(image)
    robots = '<meta name="robots" content="noindex,follow">\n' if noindex else ""
    ld = f'<script type="application/ld+json">{_safe_json(json_ld)}</script>\n' if json_ld else ""
    nav = (f'<nav><a href="/">{SITE_NAME}</a> · <a href="/listings">All listings</a> · '
           f'<a href="/listings/new">Sell something</a> · <a href="/contact">Contact</a></nav>')
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{t}</title>
<meta name="description" content="{d}">
{robots}<link rel="canonical" href="{escape(url)}">
<meta property="og:site_name" content="{SITE_NAME}">
<meta property="og:title" content="{t}">
<meta property="og:description" content="{d}">
<meta property="og:image" content="{img}">
<meta property="og:type" content="{og_type}">
<meta property="og:url" content="{escape(url)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{t}">
<meta name="twitter:description" content="{d}">
<meta name="twitter:image" content="{img}">
{ld}</head>
<body>
{nav}
<main>
{body}
</main>
</body>
</html>"""
    return HTMLResponse(content=html, status_code=status)


def _not_found(path: str) -> HTMLResponse:
    return _page(path, f"Page not found | {SITE_NAME}", "This page doesn't exist (anymore).",
                 "<h1>Page not found</h1><p><a href=\"/listings\">Browse all listings</a></p>",
                 noindex=True, status=404)


def _home(db: Session, idx: CategoryIndex) -> HTMLResponse:
    base = _base()
    body = (
        "<h1>Second hand &amp; new in Aruba — buy and sell locally</h1>"
        "<p>Marketplace.aw is Aruba's own marketplace for second-hand and new items. "
        "Find used cars, furniture, electronics, boats, bikes and more from people on the island, "
        "or post your own listing for free. Tweedehands, segunda mano, di segunda man — all in one place.</p>"
        "<h2>Latest listings</h2>" + _listing_cards(_active(db, None, HOME_LIMIT)) +
        "<h2>Categories</h2>" + _category_links(idx, idx.non_empty_children(None))
    )
    json_ld = {
        "@context": "https://schema.org", "@type": "WebSite", "name": SITE_NAME, "url": base,
        "description": HOME_DESC,
        "potentialAction": {
            "@type": "SearchAction", "target": f"{base}/listings?q={{search_term_string}}",
            "query-input": "required name=search_term_string",
        },
    }
    return _page("/", HOME_TITLE, HOME_DESC, body, json_ld=json_ld)


def _all_listings(db: Session, idx: CategoryIndex) -> HTMLResponse:
    body = (
        "<h1>Second hand &amp; new for sale in Aruba</h1>"
        + _listing_cards(_active(db, None, ALL_LIMIT))
        + "<h2>Categories</h2>" + _category_links(idx, idx.non_empty_children(None))
    )
    return _page("/listings", f"All Listings — Second Hand & New in Aruba | {SITE_NAME}",
                 "Browse everything for sale in Aruba: second-hand and new, from local sellers. No fees.", body)


def _category(db: Session, idx: CategoryIndex, slug: str) -> HTMLResponse:
    path = f"/c/{slug}"
    cat = idx.by_slug.get(slug)
    if cat is None:
        return _not_found(path)
    name = cat.name
    crumbs = " › ".join(f'<a href="/c/{escape(c.slug)}">{escape(c.name)}</a>' for c in idx.path(cat)[:-1])
    listings = _active(db, idx.subtree_ids(cat), CATEGORY_LIMIT)
    body = (
        (f"<p><a href=\"/listings\">All listings</a> › {crumbs}</p>" if crumbs else "")
        + f"<h1>{escape(name)} for sale in Aruba</h1>"
        + f"<p>Second-hand and new {escape(name.lower())} from sellers in Aruba. "
          "Contact the seller directly — no fees.</p>"
        + _category_links(idx, idx.non_empty_children(cat.id))
        + _listing_cards(listings)
    )
    return _page(path, f"{name} for Sale in Aruba — Second Hand & New | {SITE_NAME}",
                 f"Browse {name.lower()} for sale in Aruba, second hand and new. Local sellers, no fees.",
                 body, noindex=not listings)


def _attribute_rows(listing: Listing, cat: Category | None) -> str:
    attrs = listing.attributes or {}
    labels = {a.get("key"): a.get("label") for a in (cat.attributes or [])} if cat else {}
    rows = [("Condition", CONDITION_LABELS.get(listing.condition.value, listing.condition.value))]
    rows += [(labels.get(k) or k.replace("_", " ").capitalize(), str(v)) for k, v in attrs.items() if v not in (None, "")]
    if listing.location:
        rows.append(("Location", listing.location))
    return "<dl>" + "".join(f"<dt>{escape(k)}</dt><dd>{escape(v)}</dd>" for k, v in rows) + "</dl>"


def _listing(db: Session, idx: CategoryIndex, public_id: str) -> HTMLResponse:
    path = f"/listings/{public_id}"
    listing = db.query(Listing).filter(Listing.public_id == public_id).first()
    if listing is None or listing.status in _GONE:
        return _not_found(path)
    settings = get_settings()
    cat = idx.by_id.get(listing.category_id)
    images = [resolve_image_url(i, settings) for i in (listing.images or [])]
    price = _price(listing)
    crumbs = " › ".join(f'<a href="/c/{escape(c.slug)}">{escape(c.name)}</a>' for c in idx.path(cat)) if cat else ""
    status_note = {
        ListingStatus.SOLD: "<p><strong>Sold.</strong></p>",
        ListingStatus.RESERVED: "<p><strong>Reserved.</strong></p>",
        ListingStatus.EXPIRED: "<p><strong>No longer available.</strong></p>",
    }.get(listing.status, "")
    desc_html = escape(listing.description or "").replace("\n", "<br>")
    gallery = "".join(
        f'<img src="{escape(u)}" alt="{escape(listing.title)} — photo {n}" width="600" loading="lazy">'
        for n, u in enumerate(images, 1)
    )
    more = []
    if cat:
        more = [l for l in _active(db, idx.subtree_ids(cat), 9) if l.id != listing.id][:8]
    body = (
        (f'<p><a href="/listings">All listings</a> › {crumbs}</p>' if crumbs else "")
        + f"<h1>{escape(listing.title)}</h1>"
        + f"<p><strong>{price}</strong>{' (negotiable)' if listing.is_negotiable else ''}</p>"
        + status_note
        + _attribute_rows(listing, cat)
        + f"<p>{desc_html}</p>"
        + gallery
        + (f"<h2>More {escape(cat.name.lower())} in Aruba</h2>" + _listing_cards(more) if more else "")
    )
    availability = {
        ListingStatus.ACTIVE: "InStock", ListingStatus.RESERVED: "LimitedAvailability",
    }.get(listing.status, "SoldOut")
    json_ld = {
        "@context": "https://schema.org", "@type": "Product", "name": listing.title,
        "description": listing.description, "image": images,
        "offers": {
            "@type": "Offer", "price": str(listing.price), "priceCurrency": "AWG",
            "availability": f"https://schema.org/{availability}",
            "itemCondition": "https://schema.org/NewCondition" if listing.condition.value == "new"
            else "https://schema.org/UsedCondition",
            "url": f"{_base()}{path}",
        },
    }
    where = f" — {cat.name}" if cat else ""
    return _page(path, f"{listing.title} — {price}{where} in Aruba | {SITE_NAME}",
                 (listing.description or "")[:200], body, image=images[0] if images else None,
                 og_type="product", json_ld=json_ld, noindex=listing.status in _NOINDEX)


@router.get("/prerender")
def prerender(request: Request, path: str = Query("/"), category: str | None = None,
              q: str | None = None, db: Session = Depends(get_db)):
    """Serve the crawler view of a page.

    nginx rewrites `/x?a=b` to `/api/prerender?path=/x&a=b`, so the original
    query arrives as separate parameters (`category`, `q`).
    """
    path = path.split("?", 1)[0].rstrip("/") or "/"
    idx = CategoryIndex(db)
    if path == "/":
        return _home(db, idx)
    if path == "/listings":
        if category:
            return _category(db, idx, category)
        if q:
            return _page(path, f"Search “{q}” | {SITE_NAME}", f"Search results for {q} in Aruba.",
                         _listing_cards(_active(db, None, ALL_LIMIT)), noindex=True)
        return _all_listings(db, idx)
    m = re.fullmatch(r"/c/([A-Za-z0-9_-]+)", path)
    if m:
        return _category(db, idx, m.group(1))
    m = re.fullmatch(r"/listings/([A-Za-z0-9_-]+)", path)
    if m and m.group(1) != "new":
        return _listing(db, idx, m.group(1))
    if path == "/contact":
        return _page(path, f"Contact | {SITE_NAME}", HOME_DESC, "<h1>Contact Marketplace.aw</h1>")
    # Login, settings, messages, profiles, forms: nothing for a search engine.
    return _page(path, HOME_TITLE, HOME_DESC, f"<h1>{SITE_NAME}</h1>", noindex=True)


@router.get("/sitemap.xml")
def sitemap(db: Session = Depends(get_db)):
    """Home, listings index, categories that have active listings, and active listings."""
    base = _base()
    idx = CategoryIndex(db)

    def url(loc: str, lastmod: datetime | None = None) -> str:
        mod = f"<lastmod>{lastmod.date().isoformat()}</lastmod>" if lastmod else ""
        return f"  <url><loc>{escape(base + loc)}</loc>{mod}</url>"

    newest = max(idx.lastmod.values(), default=None)
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
             url("/", newest), url("/listings", newest)]
    lines += [url(f"/c/{c.slug}", idx.lastmod.get(c.id)) for c in idx.cats if idx.count.get(c.id)]
    visible_ids = set(idx.by_id)
    for l in (db.query(Listing).filter(Listing.status == ListingStatus.ACTIVE)
              .order_by(Listing.updated_at.desc()).all()):
        if l.category_id in visible_ids:
            lines.append(url(f"/listings/{l.public_id}", l.updated_at))
    lines.append("</urlset>")
    return Response(content="\n".join(lines), media_type="application/xml")
