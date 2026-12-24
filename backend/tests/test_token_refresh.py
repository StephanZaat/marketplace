"""Sliding sessions: tokens in use are renewed via X-Refreshed-Token."""
from datetime import datetime, timedelta, timezone

import jwt
import pytest

from app.config import get_settings
from app.routers import admin_auth
from app.token_refresh import REFRESH_HEADER

settings = get_settings()


def _token(sub: str, minutes_left: float, typ: str = "user") -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=minutes_left)
    return jwt.encode({"sub": sub, "exp": exp, "typ": typ}, settings.jwt_secret_key, algorithm="HS256")


def _exp(token: str) -> float:
    return jwt.decode(token, settings.jwt_secret_key, algorithms=["HS256"])["exp"]


class TestUserTokenRefresh:
    def test_fresh_token_is_not_renewed(self, auth_client):
        resp = auth_client.get("/api/auth/me")
        assert resp.status_code == 200
        assert REFRESH_HEADER not in resp.headers

    def test_aged_token_is_renewed_with_full_lifetime(self, client, user):
        old = _token(str(user.id), minutes_left=60)
        resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {old}"})
        assert resp.status_code == 200
        new = resp.headers[REFRESH_HEADER]
        lifetime = settings.jwt_expire_minutes * 60
        assert _exp(new) - datetime.now(timezone.utc).timestamp() == pytest.approx(lifetime, abs=60)

        again = client.get("/api/auth/me", headers={"Authorization": f"Bearer {new}"})
        assert again.status_code == 200
        assert REFRESH_HEADER not in again.headers

    def test_expired_token_is_rejected(self, client, user):
        old = _token(str(user.id), minutes_left=-1)
        resp = client.get("/api/auth/me", headers={"Authorization": f"Bearer {old}"})
        assert resp.status_code == 401
        assert REFRESH_HEADER not in resp.headers


    def test_token_from_before_the_login_code_fix_is_rejected(self, client, user):
        exp = datetime.now(timezone.utc) + timedelta(days=20)
        old = jwt.encode({"sub": str(user.id), "exp": exp}, settings.jwt_secret_key, algorithm="HS256")
        assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old}"}).status_code == 401


class TestAdminTokenRefresh:
    def test_fresh_token_is_not_renewed(self, admin_client):
        resp = admin_client.get("/api/admin/auth/me")
        assert resp.status_code == 200
        assert REFRESH_HEADER not in resp.headers

    def test_old_8h_token_is_upgraded_to_7_days(self, client, admin):
        old = _token(admin.username, minutes_left=8 * 60, typ="admin")
        resp = client.get("/api/admin/auth/me", headers={"Authorization": f"Bearer {old}"})
        assert resp.status_code == 200
        new = resp.headers[REFRESH_HEADER]
        lifetime = admin_auth.ACCESS_TOKEN_EXPIRE_MINUTES * 60
        assert lifetime == 7 * 24 * 3600
        assert _exp(new) - datetime.now(timezone.utc).timestamp() == pytest.approx(lifetime, abs=60)

    def test_preauth_token_is_not_renewed(self, client, admin):
        pre = admin_auth.create_access_token({"sub": admin.username, "stage": "pre-auth"}, expire_minutes=5)
        resp = client.get("/api/admin/auth/me", headers={"Authorization": f"Bearer {pre}"})
        assert resp.status_code == 401
        assert REFRESH_HEADER not in resp.headers
