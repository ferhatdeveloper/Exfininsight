"""Host yönetimi — AUTH_REQUIRED kapalı olsa bile her zaman kimlik ister.

Kabul: API_KEY (X-API-Key / Bearer) veya admin JWT (Logo ADMIN → exfin_admin).
Normal Logo kullanıcısı 403. Kimlik yoksa 401.
"""

from __future__ import annotations

import hmac
from typing import Any, Optional

from fastapi import Depends, Header, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import Settings, get_settings
from app.middleware.auth import _verify_hs256

_bearer = HTTPBearer(auto_error=False)

_ADMIN_ROLES = frozenset(
    {
        "exfin_admin",
        "tenant_admin",
        "platform_superadmin",
        "admin",
    }
)


def identity_is_host_admin(identity: dict[str, Any]) -> bool:
    role = str(identity.get("role") or identity.get("app_role") or "").lower()
    app_role = str(
        (identity.get("claims") or {}).get("app_role")
        or identity.get("app_role")
        or ""
    ).lower()
    sub = str(identity.get("sub") or "").strip().upper()
    if role in _ADMIN_ROLES or app_role in _ADMIN_ROLES:
        return True
    if sub == "ADMIN":
        return True
    return False


async def require_host_admin(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    """AUTH_REQUIRED bypass yok. Yalnızca API anahtarı veya admin JWT."""
    token_q = (
        request.query_params.get("access_token")
        or request.query_params.get("token")
        or ""
    ).strip()

    identity: Optional[dict[str, Any]] = None

    if settings.api_key:
        if x_api_key and hmac.compare_digest(x_api_key, settings.api_key):
            identity = {
                "authenticated": True,
                "method": "api_key",
                "sub": "api_key",
                "role": "exfin_admin",
            }
        elif credentials and hmac.compare_digest(credentials.credentials, settings.api_key):
            identity = {
                "authenticated": True,
                "method": "api_key_bearer",
                "sub": "api_key",
                "role": "exfin_admin",
            }
        elif token_q and hmac.compare_digest(token_q, settings.api_key):
            identity = {
                "authenticated": True,
                "method": "api_key_query",
                "sub": "api_key",
                "role": "exfin_admin",
            }

    if identity is None:
        bearer = credentials.credentials if credentials else ""
        jwt_candidate = bearer or token_q
        secret = (settings.jwt_secret or "").strip()
        if jwt_candidate and secret:
            if not (settings.api_key and hmac.compare_digest(jwt_candidate, settings.api_key)):
                try:
                    claims = _verify_hs256(jwt_candidate, secret)
                    identity = {
                        "authenticated": True,
                        "method": "jwt_query" if not bearer else "jwt",
                        "sub": claims.get("sub"),
                        "name": claims.get("name"),
                        "role": claims.get("role") or claims.get("app_role"),
                        "app_role": claims.get("app_role"),
                        "firm_code": claims.get("firm_code"),
                        "claims": claims,
                    }
                except HTTPException:
                    if bearer:
                        raise

    if identity is None:
        raise HTTPException(
            status_code=401,
            detail="Host yönetimi için admin JWT veya API_KEY gerekli.",
        )

    if not identity_is_host_admin(identity):
        raise HTTPException(
            status_code=403,
            detail="Host yönetimi yalnızca admin (Logo ADMIN / API_KEY) içindir.",
        )
    return identity
