"""Crawler pages (/api/prerender) and the sitemap."""
import pytest

from app.models.category import Category
from app.models.listing import Listing, ListingCondition, ListingStatus
from app.utils import generate_public_id


@pytest.fixture()
def subcategory(db, category) -> Category:
    cat = Category(name="Phones", slug="seo-phones", parent_id=category.id, public_id=generate_public_id(),
                   attributes=[{"key": "brand", "label": "Brand", "type": "text"}])
    db.add(cat)
    db.commit()
    return cat


@pytest.fixture()
def empty_category(db) -> Category:
    cat = Category(name="Pianos", slug="seo-pianos", public_id=generate_public_id())
    db.add(cat)
    db.commit()
    return cat


def _listing(db, user, cat, title="iPhone 12", status=ListingStatus.ACTIVE) -> Listing:
    l = Listing(title=title, description="Great phone.\nBarely used.", price=450, condition=ListingCondition.GOOD,
                status=status, seller_id=user.id, category_id=cat.id, images=["listings/1/a.jpg"],
                attributes={"brand": "Apple"}, public_id=generate_public_id())
    db.add(l)
    db.commit()
    return l


def _bot(client, path, **params):
    return client.get("/api/prerender", params={"path": path, **params})


def test_home_links_to_listings_and_non_empty_categories(client, db, user, category, subcategory, empty_category):
    l = _listing(db, user, subcategory)
    html = _bot(client, "/").text
    assert "Second hand" in html
    assert f'href="/listings/{l.public_id}"' in html
    assert 'href="/c/electronics"' in html
    assert 'href="/c/seo-pianos"' not in html


def test_category_page_lists_subtree_listings(client, db, user, category, subcategory):
    l = _listing(db, user, subcategory)
    resp = _bot(client, "/c/electronics")
    assert resp.status_code == 200
    assert "<title>Electronics for Sale in Aruba" in resp.text
    assert f'href="/listings/{l.public_id}"' in resp.text
    assert 'href="/c/seo-phones"' in resp.text
    assert "noindex" not in resp.text


def test_legacy_category_query_url(client, db, user, category, subcategory):
    _listing(db, user, subcategory)
    # nginx passes /listings?category=x as path=/listings&category=x
    assert "<title>Electronics for Sale" in _bot(client, "/listings", category="electronics").text


def test_empty_category_is_noindex(client, empty_category):
    resp = _bot(client, "/c/seo-pianos")
    assert resp.status_code == 200
    assert 'content="noindex,follow"' in resp.text


def test_unknown_category_is_404(client):
    assert _bot(client, "/c/does-not-exist").status_code == 404


def test_listing_page_has_content_and_breadcrumbs(client, db, user, category, subcategory):
    l = _listing(db, user, subcategory)
    resp = _bot(client, f"/listings/{l.public_id}")
    html = resp.text
    assert resp.status_code == 200
    assert "<h1>iPhone 12</h1>" in html
    assert "AWG 450" in html
    assert "Great phone.<br>Barely used." in html
    assert "<dt>Brand</dt><dd>Apple</dd>" in html
    assert 'href="/c/electronics"' in html and 'href="/c/seo-phones"' in html
    assert '"priceCurrency": "AWG"' in html
    assert "noindex" not in html


def test_listing_html_is_escaped(client, db, user, category):
    l = _listing(db, user, category, title="<script>x</script>")
    assert "<script>x</script>" not in _bot(client, f"/listings/{l.public_id}").text


@pytest.mark.parametrize("status,code,noindex", [
    (ListingStatus.SOLD, 200, True),
    (ListingStatus.RESERVED, 200, False),
    (ListingStatus.PENDING, 404, True),
    (ListingStatus.INACTIVE, 404, True),
])
def test_listing_status_visibility(client, db, user, category, status, code, noindex):
    l = _listing(db, user, category, status=status)
    resp = _bot(client, f"/listings/{l.public_id}")
    assert resp.status_code == code
    assert ("noindex" in resp.text) == noindex


def test_private_pages_are_noindex(client):
    assert "noindex" in _bot(client, "/settings").text


def test_sitemap_skips_empty_categories_and_inactive_listings(client, db, user, category, subcategory, empty_category):
    active = _listing(db, user, subcategory)
    sold = _listing(db, user, subcategory, status=ListingStatus.SOLD)
    xml = client.get("/api/sitemap.xml").text
    assert "/c/electronics</loc>" in xml and "/c/seo-phones</loc>" in xml
    assert "/c/seo-pianos</loc>" not in xml
    assert f"/listings/{active.public_id}</loc><lastmod>" in xml
    assert sold.public_id not in xml
