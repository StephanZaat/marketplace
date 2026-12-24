"""Admin 2FA: a code works once, also within the time it is valid."""
import pyotp
import pytest


@pytest.fixture
def totp(admin, db):
    admin.totp_secret = pyotp.random_base32()
    admin.totp_enabled = True
    db.commit()
    return pyotp.TOTP(admin.totp_secret)


def _verify(client, admin, code):
    from app.routers.admin_auth import create_access_token
    token = create_access_token({"sub": admin.username, "stage": "pre-auth"})
    return client.post("/api/admin/auth/totp/verify", json={"code": code}, headers={"Authorization": f"Bearer {token}"}).status_code


def test_a_code_works_once(client, admin, totp):
    code = totp.now()
    assert _verify(client, admin, code) == 200
    assert _verify(client, admin, code) == 400


def test_an_older_code_is_refused_after_a_newer_one(client, admin, totp):
    import time
    now = int(time.time())
    assert _verify(client, admin, totp.at(now)) == 200
    assert _verify(client, admin, totp.at(now - 30)) == 400


def test_the_next_code_works(client, admin, totp):
    import time
    now = int(time.time())
    assert _verify(client, admin, totp.at(now)) == 200
    assert _verify(client, admin, totp.at(now + 30)) == 200


def test_a_wrong_code_uses_nothing_up(client, admin, totp):
    code = totp.now()
    wrong = f"{(int(code) + 1) % 1_000_000:06d}"
    assert _verify(client, admin, wrong) == 400
    assert _verify(client, admin, code) == 200
