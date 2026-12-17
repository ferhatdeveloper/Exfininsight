"""JWT / API key doğrulama — auth gateway JWT_SECRET ile uyumlu."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Any, Optional

from fastapi import Depends, Header, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import Settings, get_settings

_bearer = HTTPBearer(auto_error=False)


def _b64url_decode(segment: str) -> bytes:
    pad = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + pad)


def _verify_hs256(token: str, secret: str) -> dict[str, Any]:
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
    except ValueError as e:
        raise HTTPException(status_code=401, detail="Malformed JWT") from e

    signing = f"{header_b64}.{payload_b64}".encode("ascii")
    expected = hmac.new(secret.encode("utf-8"), signing, hashlib.sha256).digest()
    given = _b64url_decode(sig_b64)
    if not hmac.compare_digest(expected, given):
        raise HTTPException(status_code=401, detail="Invalid JWT signature")

    payload = json.loads(_b64url_decode(payload_b64))
    exp = payload.get("exp")
    if exp is not None and int(exp) < int(time.time()):
        raise HTTPException(status_code=401, detail="JWT expired")
    return payload


async def require_auth(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    """
    AUTH_REQUIRED=false → her zaman geçer (dev).
    Aksi halde: Bearer JWT (aynı JWT_SECRET) veya X-API-Key / Bearer api_key.

    EventSource header gönderemez; SSE için `?access_token=` / `?token=`
    query param da kabul edilir (JWT veya API key).
    """
    if not settings.auth_required:
        return {
            "authenticated": False,
            "method": "bypass",
            "sub": "anonymous",
            "role": "exfin_user",
        }

    token_q = (
        request.query_params.get("access_token")
        or request.query_params.get("token")
        or ""
    ).strip()

    if settings.api_key:
        if x_api_key and hmac.compare_digest(x_api_key, settings.api_key):
            return {
                "authenticated": True,
                "method": "api_key",
                "sub": "api_key",
                "role": "exfin_admin",
            }
        if credentials and credentials.credentials == settings.api_key:
            return {
                "authenticated": True,
                "method": "api_key_bearer",
                "sub": "api_key",
                "role": "exfin_admin",
            }
        if token_q and hmac.compare_digest(token_q, settings.api_key):
            return {
                "authenticated": True,
                "method": "api_key_query",
                "sub": "api_key",
                "role": "exfin_admin",
            }

    bearer = credentials.credentials if credentials else ""
    jwt_candidate = bearer or token_q
    if jwt_candidate and settings.jwt_secret:
        # API key as bearer already handled; try JWT
        if not (settings.api_key and hmac.compare_digest(jwt_candidate, settings.api_key)):
            try:
                claims = _verify_hs256(jwt_candidate, settings.jwt_secret)
                return {
                    "authenticated": True,
                    "method": "jwt_query" if not bearer else "jwt",
                    "sub": claims.get("sub"),
                    "name": claims.get("name"),
                    "role": claims.get("role") or claims.get("app_role"),
                    "app_role": claims.get("app_role"),
                    "firm_no": claims.get("firm_no"),
                    "firm_code": claims.get("firm_code"),
                    "tenant_id": claims.get("tenant_id"),
                    "email": claims.get("email"),
                    "claims": claims,
                }
            except HTTPException:
                if bearer:
                    raise

    raise HTTPException(status_code=401, detail="Authentication required")
