"""Lightweight auth helpers (prefer upstream JWT from services/auth)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from fastapi import APIRouter, Depends, Form, HTTPException

from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.models.schemas import TokenResponse

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _issue_hs256(payload: dict, secret: str) -> str:
    header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = _b64url(json.dumps(payload, separators=(",", ":")).encode())
    sig = hmac.new(
        secret.encode("utf-8"),
        f"{header}.{body}".encode("ascii"),
        hashlib.sha256,
    ).digest()
    return f"{header}.{body}.{_b64url(sig)}"


@router.get("/status")
async def auth_status(
    identity: dict = Depends(require_auth),
    settings: Settings = Depends(get_settings),
):
    return {
        "auth_required": settings.auth_required,
        "api_key_configured": bool(settings.api_key),
        "jwt_configured": bool(settings.jwt_secret),
        "identity": {
            "authenticated": identity.get("authenticated"),
            "method": identity.get("method"),
            "sub": identity.get("sub"),
        },
    }


@router.post("/login", response_model=TokenResponse)
async def login(
    username: str = Form(...),
    password: str = Form(...),
    settings: Settings = Depends(get_settings),
):
    """
    Optional local login for tooling. Prefer services/auth for SaaS users.
    Accepts API_KEY as password when username is 'api' or matches LOGO_REST_USERNAME.
    """
    if not settings.jwt_secret and not settings.api_key:
        raise HTTPException(
            status_code=503,
            detail="Configure JWT_SECRET or API_KEY for local login",
        )

    ok = False
    if settings.api_key and password == settings.api_key:
        ok = True
    if (
        settings.logo_rest_username
        and username == settings.logo_rest_username
        and password == (settings.logo_rest_password or "")
    ):
        ok = True
    if username == "api" and settings.api_key and password == settings.api_key:
        ok = True

    if not ok:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    secret = settings.jwt_secret or settings.api_key
    token = _issue_hs256(
        {
            "sub": username,
            "iat": int(time.time()),
            "exp": int(time.time()) + 86400,
        },
        secret,
    )
    return TokenResponse(access_token=token)


@router.get("/me")
async def me(identity: dict = Depends(require_auth)):
    return identity
