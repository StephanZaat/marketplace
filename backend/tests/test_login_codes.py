"""Login codes live on the server: the browser never gets anything the code can be derived from."""
from datetime import datetime, timedelta, timezone

import pytest

from app.login_codes import MAX_ATTEMPTS, issue_login_code
from app.models.login_code import LoginCode
from app.routers import admin_auth
from app.routers.auth import create_access_token


def _verify(client, email, code, token):
    return client.post("/api/auth/otp-verify", json={"email": email, "code": code, "otp_token": token})


def _wrong(code: str) -> str:
    return "000000" if code != "000000" else "111111"


def test_sent_token_reveals_nothing_about_the_code(client, db, user):
    token = client.post("/api/auth/otp-send", json={"email": user.email}).json()["otp_token"]
    assert "." not in token  # a random handle, not a readable JWT
    row = db.query(LoginCode).one()
    assert token not in (row.token_hash, row.code_hash)


def test_code_works_once(client, db, user):
    token, code = issue_login_code(db, user.email)
    assert _verify(client, user.email, code, token).status_code == 200
    assert _verify(client, user.email, code, token).status_code == 401


def test_right_code_is_refused_after_too_many_wrong_ones(client, db, user):
    token, code = issue_login_code(db, user.email)
    for _ in range(MAX_ATTEMPTS):
        assert _verify(client, user.email, _wrong(code), token).status_code == 401
    assert _verify(client, user.email, code, token).status_code == 401


def test_one_typo_is_forgiven(client, db, user):
    token, code = issue_login_code(db, user.email)
    _verify(client, user.email, _wrong(code), token)
    assert _verify(client, user.email, code, token).status_code == 200


def test_code_expires(client, db, user):
    token, code = issue_login_code(db, user.email)
    db.query(LoginCode).update({"created_at": datetime.now(timezone.utc) - timedelta(minutes=11)})
    db.commit()
    assert _verify(client, user.email, code, token).status_code == 401


def test_code_only_works_for_its_own_address(client, db, user, user2):
    token, code = issue_login_code(db, user.email)
    assert _verify(client, user2.email, code, token).status_code == 401


def test_address_gets_a_limited_number_of_codes(client, user):
    statuses = [client.post("/api/auth/otp-send", json={"email": user.email}).status_code for _ in range(6)]
    assert statuses == [200] * 5 + [429]


@pytest.mark.parametrize("path", ["/api/auth/me", "/api/admin/auth/me"])
def test_only_its_own_kind_of_session_token_is_accepted(client, user, admin, path):
    """A user token never opens admin and the other way round, whatever the names are."""
    admin.username = str(user.id)
    user_token = create_access_token(user.id)
    admin_token = admin_auth.create_access_token({"sub": admin.username})
    wrong = admin_token if path == "/api/auth/me" else user_token
    assert client.get(path, headers={"Authorization": f"Bearer {wrong}"}).status_code == 401
