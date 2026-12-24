"""Bugs found in the December 2026 audit."""
import io
from datetime import datetime, timedelta, timezone

import pytest
from PIL import Image
from sqlalchemy import event

from app import email as mail
from app.config import Settings
from app.database import engine
from app.models.listing import Listing, ListingStatus
from app.models.user import User
from app.storage import _IMAGES_DIR
from app.traffic import clean_path


@pytest.fixture()
def ad(auth_client, listing_payload):
    return auth_client.post("/api/listings", json=listing_payload).json()


def _png(mode="RGB", size=(40, 30)) -> bytes:
    buf = io.BytesIO()
    Image.new(mode, size).save(buf, "PNG")
    return buf.getvalue()


def _set(db, ad, **values):
    db.query(Listing).filter(Listing.public_id == ad["id"]).update(values, synchronize_session=False)
    db.commit()
    db.expire_all()


def _get(db, ad) -> Listing:
    db.expire_all()
    return db.query(Listing).filter(Listing.public_id == ad["id"]).one()


# ── Privacy ───────────────────────────────────────────────────────────────────

class TestPrivateDetails:
    def test_chat_hides_numbers_that_are_not_public(self, auth_client2, db, user, ad):
        user.phone, user.whatsapp, user.contact_method = "+2975600001", "+2975600002", "whatsapp"
        db.commit()
        seller = auth_client2.post(f"/api/messages/start/{ad['id']}", json={"body": "hi"}).json()["seller"]
        assert (seller["phone"], seller["whatsapp"]) == (None, "+2975600002")

    def test_nobody_sees_an_email_address(self, client, db, user, ad):
        user.contact_method = "email,phone"
        db.commit()
        assert user.email not in client.get(f"/api/listings/{ad['id']}").text

    def test_nameless_sender_is_not_shown_by_email(self, auth_client2, user2, ad, monkeypatch):
        sent = {}

        async def capture(**kw):
            sent.update(kw)
        monkeypatch.setattr(mail, "send_new_message", capture)
        auth_client2.patch("/api/users/me", json={"full_name": ""})
        auth_client2.post(f"/api/messages/start/{ad['id']}", json={"body": "hi"})
        assert user2.email not in sent["sender_name"]

    def test_authenticator_secret_is_not_shown_again_once_2fa_is_on(self, admin_client, db, admin):
        assert admin_client.get("/api/admin/auth/totp/setup").json()["secret"]
        admin.totp_enabled = True
        db.commit()
        body = admin_client.get("/api/admin/auth/totp/setup").json()
        assert body == {"qr_uri": "", "secret": "", "enabled": True}

    def test_removed_ad_leaves_favourites(self, auth_client, auth_client2, ad):
        auth_client2.post(f"/api/favorites/{ad['id']}")
        auth_client.delete(f"/api/listings/{ad['id']}")
        assert auth_client2.get("/api/favorites").json() == []


class TestDeleteAccount:
    def test_removes_the_user_and_their_ads(self, auth_client, client, db, user, ad):
        uid = user.id
        assert auth_client.delete("/api/users/me").status_code == 204
        assert db.query(User).filter(User.id == uid).first() is None
        assert client.get(f"/api/listings/{ad['id']}").status_code == 404

    def test_may_sign_up_again(self, auth_client, client, user):
        email = user.email
        auth_client.delete("/api/users/me")
        assert client.post("/api/auth/otp-send", json={"email": email}).status_code == 200


# ── Ad lifetime ───────────────────────────────────────────────────────────────

class TestExpiryClock:
    OLD = timedelta(days=24)

    def _age(self, db, ad) -> int:
        return (datetime.now(timezone.utc) - _get(db, ad).updated_at).days

    def test_a_view_does_not_restart_it(self, client, db, ad):
        _set(db, ad, updated_at=datetime.now(timezone.utc) - self.OLD)
        client.get(f"/api/listings/{ad['id']}")
        assert _get(db, ad).view_count == 1
        assert self._age(db, ad) == 24

    async def _check(self, db, monkeypatch) -> list[str]:
        from app import scheduler
        sent = []

        async def warned(user, listing):
            sent.append("warning")

        async def expired(user, listing):
            sent.append("expired")
        monkeypatch.setattr(mail, "send_listing_expiry_warning", warned)
        monkeypatch.setattr(mail, "send_listing_expired", expired)
        monkeypatch.setattr(scheduler, "SessionLocal", lambda: db)
        monkeypatch.setattr(db, "close", lambda: None)
        await scheduler._run_checks()
        return sent

    @pytest.mark.asyncio
    async def test_the_warning_does_not_restart_it(self, db, ad, monkeypatch):
        _set(db, ad, updated_at=datetime.now(timezone.utc) - self.OLD)
        assert await self._check(db, monkeypatch) == ["warning"]
        assert self._age(db, ad) == 24
        assert await self._check(db, monkeypatch) == []
        _set(db, ad, updated_at=datetime.now(timezone.utc) - timedelta(days=31))
        assert await self._check(db, monkeypatch) == ["expired"]

    @pytest.mark.asyncio
    async def test_warns_again_after_the_ad_was_touched(self, db, ad, monkeypatch):
        _set(db, ad, reminder_sent=True)  # warned earlier, then edited: the clock runs from now
        assert await self._check(db, monkeypatch) == []
        _set(db, ad, updated_at=datetime.now(timezone.utc) - self.OLD)
        assert await self._check(db, monkeypatch) == ["warning"]


# ── Input ─────────────────────────────────────────────────────────────────────

class TestBadInput:
    @pytest.mark.parametrize("change", [
        {"price": 1e12}, {"title": "a\x00b"}, {"contact_method": "x" * 150},
        {"attributes": {"x": "y" * 5000}}, {"attributes": {f"k{i}": "v" for i in range(100)}},
        {"attributes": {"x": {"nested": 1}}},
    ])
    def test_ad_is_refused_not_a_server_error(self, auth_client, listing_payload, change):
        assert auth_client.post("/api/listings", json={**listing_payload, **change}).status_code == 422

    def test_unknown_condition_filter(self, client):
        assert client.get("/api/listings?condition=foo").status_code == 422

    def test_language_code_too_long(self, auth_client):
        assert auth_client.patch("/api/users/me", json={"preferred_language": "12345678"}).status_code == 422

    def test_huge_report(self, client, ad):
        r = client.post(f"/api/reports/listings/{ad['id']}", json={"reason": "spam", "details": "x" * 3000})
        assert r.status_code == 422

    def test_search_takes_wildcards_literally(self, client, ad):
        assert client.get("/api/listings?q=%25").json() == []


class TestPhotos:
    def _upload(self, c, data, name="x.png"):
        return c.post("/api/uploads", files={"file": (name, data, "image/png")})

    def test_unreadable_file_is_refused(self, auth_client):
        assert self._upload(auth_client, b"hello").status_code == 400

    def test_other_formats_are_refused_whatever_the_extension(self, auth_client):
        buf = io.BytesIO()
        Image.new("RGB", (5, 5)).save(buf, "TIFF")
        assert self._upload(auth_client, buf.getvalue()).status_code == 400

    @pytest.mark.parametrize("mode", ["LA", "I;16", "RGBA", "P", "L"])
    def test_every_png_flavour_works(self, auth_client, mode):
        r = self._upload(auth_client, _png(mode))
        assert r.status_code == 201
        auth_client.delete("/api/uploads", params={"key": r.json()["key"]})

    def test_transparent_background_becomes_white(self, auth_client):
        key = self._upload(auth_client, _png("RGBA")).json()["key"]
        assert min(Image.open(_IMAGES_DIR / key).getpixel((5, 5))) > 250
        auth_client.delete("/api/uploads", params={"key": key})

    def test_refused_avatar_keeps_the_old_one(self, auth_client):
        def avatar(name, data):
            return auth_client.post("/api/users/me/avatar", files={"file": (name, data, "image/png")})
        old = _IMAGES_DIR / avatar("a.png", _png()).json()["avatar_url"].removeprefix("/images/")
        assert avatar("a.gif", b"x").status_code == 400
        assert old.exists()
        auth_client.delete("/api/users/me/avatar")
        assert not old.exists()

    def test_photo_taken_off_an_ad_is_deleted(self, auth_client, listing_payload):
        key = self._upload(auth_client, _png()).json()["key"]
        ad = auth_client.post("/api/listings", json={**listing_payload, "images": [key]}).json()
        assert (_IMAGES_DIR / key).exists()
        auth_client.patch(f"/api/listings/{ad['id']}", json={"images": []})
        assert not (_IMAGES_DIR / key).exists()


# ── Search, chat, admin ───────────────────────────────────────────────────────

def test_location_filter_uses_the_location_shown_on_the_card(client, db, user, ad):
    user.location = "Noord"
    db.commit()
    assert [x["id"] for x in client.get("/api/listings?location=Noord").json()] == [ad["id"]]
    assert client.get("/api/listings/category-counts?location=Noord").json()["electronics"] == 1
    assert client.get("/api/listings?location=Savaneta").json() == []


@pytest.mark.parametrize("status", [ListingStatus.INACTIVE, ListingStatus.PENDING, ListingStatus.SOLD])
def test_no_new_chat_about_an_ad_that_is_not_for_sale(auth_client2, db, ad, status):
    _set(db, ad, status=status)
    assert auth_client2.post(f"/api/messages/start/{ad['id']}", json={"body": "hi"}).status_code in (400, 404)


def test_inbox_queries_do_not_grow_with_messages(auth_client2, ad):
    conv = auth_client2.post(f"/api/messages/start/{ad['id']}", json={"body": "hi"}).json()
    for i in range(20):
        auth_client2.post(f"/api/messages/{conv['id']}", json={"body": str(i)})
    queries = []

    def count(*args):
        queries.append(args[2])
    event.listen(engine, "before_cursor_execute", count)
    try:
        inbox = auth_client2.get("/api/messages").json()
    finally:
        event.remove(engine, "before_cursor_execute", count)
    assert [m["body"] for m in inbox[0]["messages"]] == ["hi"] + [str(i) for i in range(20)]
    assert len(queries) <= 12


def test_admin_chat_search_looks_beyond_the_first_page(admin_client, auth_client, auth_client2, listing_payload):
    for title in ("Red kite", "Blue boat"):
        lid = auth_client.post("/api/listings", json={**listing_payload, "title": title}).json()["id"]
        auth_client2.post(f"/api/messages/start/{lid}", json={"body": "hi"})
    body = admin_client.get("/api/admin/messages?limit=1&q=red").json()
    assert body["total"] == 1
    assert [i["listing"]["title"] for i in body["items"]] == ["Red kite"]


# ── Mail, config ──────────────────────────────────────────────────────────────

class TestMail:
    @pytest.fixture()
    def outbox(self, monkeypatch):
        sent = []

        async def capture(**kw):
            sent.append(kw)
        monkeypatch.setattr(mail, "_send", capture)
        return sent

    @pytest.mark.asyncio
    async def test_plain_text_is_not_html_escaped(self, outbox):
        await mail.send_new_message(recipient_email="a@b.co", recipient_name="A", sender_name="B",
                                    listing_title="Table & chairs", message_body="<ok>", conversation_id="x")
        assert "Table & chairs" in outbox[0]["text"] and "<ok>" in outbox[0]["text"]
        assert "Table &amp; chairs" in outbox[0]["html"] and "&lt;ok&gt;" in outbox[0]["html"]

    @pytest.mark.asyncio
    async def test_digest_links_to_the_users_own_profile(self, outbox, user):
        await mail.send_category_digest(user, [{"category_name": "Cars", "listings": [
            {"id": "abc", "title": "Yaris", "price": "1.00", "location": ""}]}])
        assert f"/profile/{user.public_id}" in outbox[0]["html"] and f"/profile/{user.public_id}" in outbox[0]["text"]


def test_public_site_refuses_to_start_with_placeholder_secrets():
    with pytest.raises(ValueError):
        Settings(_env_file=None, site_url="https://marketplace.aw", jwt_secret_key="change_jwt_secret_in_production", secret_key="x" * 40)
    Settings(_env_file=None, site_url="http://localhost", jwt_secret_key="change_jwt_secret_in_production", secret_key="x")


def test_every_photo_has_a_thumbnail(auth_client, listing_payload):
    key = auth_client.post("/api/uploads", files={"file": ("a.png", _png(), "image/png")}).json()["key"]
    ad = auth_client.post("/api/listings", json={**listing_payload, "images": [key]}).json()
    assert len(ad["thumbnails"]) == 1
    assert ad["thumbnails"][0] == ad["thumbnail"] != ad["images"][0]


def test_blank_profile_fields_are_stored_as_missing(auth_client):
    me = auth_client.patch("/api/users/me", json={"full_name": "  ", "phone": ""}).json()
    assert me["full_name"] is None and me["phone"] is None


@pytest.mark.parametrize("path, stored", [
    ("/messages/abc123", "/messages/…"), ("/profile/abc123", "/profile/…"),
    ("/messages", "/messages"), ("/listings/abc123", "/listings/abc123"),
])
def test_visitor_numbers_dont_say_whose_page_it_was(path, stored):
    assert clean_path(path) == stored
