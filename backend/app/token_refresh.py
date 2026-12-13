"""Sliding sessions: a token in use gets replaced before it expires.

Once a token has used up REFRESH_AFTER of its lifetime, the auth dependency
puts a fresh one in the X-Refreshed-Token response header; the frontend
stores it. A login therefore only expires after a full lifetime unused.
"""
import time

from fastapi import Response

REFRESH_HEADER = "X-Refreshed-Token"
REFRESH_AFTER = 0.1


def needs_refresh(payload: dict, lifetime_minutes: int) -> bool:
    exp = payload.get("exp")
    if not isinstance(exp, (int, float)):
        return False
    remaining = exp - time.time()
    return remaining < lifetime_minutes * 60 * (1 - REFRESH_AFTER)


def set_refreshed_token(response: Response, token: str) -> None:
    response.headers[REFRESH_HEADER] = token
