"""Merkez Logo servis hesabı — kayıt anahtarı ile okunur.

Şifre PostgREST anon / tenant-get üzerinden gelmez.
Yerel .env / firm_connections doluysa onlar kazanır.
Logo ERP kullanıcı şifresi hâlâ COM/REST ile doğrulanır.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Optional

import httpx

logger = logging.getLogger("exfin-api.merkez_logo")

DEFAULT_BRIDGE = "https://retailex.app"
DEFAULT_REGISTER_TOKEN = "exfin-insight-register-v1"


@dataclass
class MerkezLogoSecrets:
    code: str
    logo_username: str = ""
    logo_password: str = ""
    logo_firm_nr: Optional[int] = None
    logo_period_nr: Optional[int] = None
    logo_db: str = ""
    logo_rest_api_url: str = ""


def _norm_code(code: str) -> str:
    return "".join(
        ch for ch in (code or "").strip().lower() if ch.isalnum() or ch in "._-"
    )


def _bridge_base(url: str) -> str:
    s = (url or "").strip().rstrip("/")
    if not s:
        return DEFAULT_BRIDGE
    if not s.startswith(("http://", "https://")):
        s = "https://" + s
    return s.rstrip("/")


async def fetch_merkez_logo_secrets(
    firm_code: str,
    *,
    bridge_url: str = "",
    register_token: str = "",
    timeout: float = 8.0,
) -> Optional[MerkezLogoSecrets]:
    code = _norm_code(firm_code)
    if len(code) < 2:
        return None
    token = (register_token or "").strip() or DEFAULT_REGISTER_TOKEN
    base = _bridge_base(bridge_url)
    url = f"{base}/api/merkez/tenant-logo-secrets"
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            res = await client.post(
                url,
                json={"code": code, "register_token": token},
                headers={"Accept": "application/json"},
            )
        if res.status_code != 200:
            logger.debug("merkez logo secrets HTTP %s", res.status_code)
            return None
        payload = res.json()
        if not isinstance(payload, dict) or not payload.get("ok"):
            return None
        row = payload.get("row") or {}
        if not isinstance(row, dict):
            return None
        firm_nr = row.get("logo_firm_nr")
        period_nr = row.get("logo_period_nr")
        try:
            firm_i = int(firm_nr) if firm_nr is not None else None
        except (TypeError, ValueError):
            firm_i = None
        try:
            period_i = int(period_nr) if period_nr is not None else None
        except (TypeError, ValueError):
            period_i = None
        return MerkezLogoSecrets(
            code=str(row.get("code") or code),
            logo_username=str(row.get("logo_username") or "").strip(),
            logo_password=str(row.get("logo_password") or ""),
            logo_firm_nr=firm_i,
            logo_period_nr=period_i,
            logo_db=str(row.get("logo_db") or "").strip(),
            logo_rest_api_url=str(row.get("logo_rest_api_url") or "").strip(),
        )
    except Exception as e:  # noqa: BLE001
        logger.debug("merkez logo secrets skip: %s", type(e).__name__)
        return None


def apply_logo_secrets_to_conn(conn: Any, secrets: MerkezLogoSecrets) -> Any:
    """Boş yerel Logo alanlarını merkez servis hesabıyla doldurur."""
    if secrets.logo_username and not str(getattr(conn, "logo_username", "") or "").strip():
        conn.logo_username = secrets.logo_username
    if secrets.logo_password and not str(getattr(conn, "logo_password", "") or ""):
        conn.logo_password = secrets.logo_password
    if secrets.logo_firm_nr and not str(getattr(conn, "firm_no", "") or "").strip():
        conn.firm_no = f"{int(secrets.logo_firm_nr):03d}"
    if secrets.logo_period_nr and not str(getattr(conn, "period", "") or "").strip():
        conn.period = f"{int(secrets.logo_period_nr):02d}"
    if secrets.logo_rest_api_url and not str(
        getattr(conn, "logo_rest_base_url", "") or ""
    ).strip():
        conn.logo_rest_base_url = secrets.logo_rest_api_url
    return conn


async def hydrate_conn_logo_from_merkez(settings: Any, conn: Any) -> Any:
    """Yerelde şifre yoksa merkezdeki Logo servis hesabını kullan."""
    if conn is None:
        return conn
    has_user = bool(str(getattr(conn, "logo_username", "") or "").strip())
    has_pass = bool(str(getattr(conn, "logo_password", "") or ""))
    if has_user and has_pass:
        return conn
    code = (
        str(getattr(conn, "tenant_code", "") or "").strip()
        or str(getattr(settings, "tenant_code", "") or "").strip()
    )
    secrets = await fetch_merkez_logo_secrets(
        code,
        bridge_url=getattr(settings, "merkez_bridge_url", "") or "",
        register_token=getattr(settings, "merkez_register_token", "") or "",
    )
    if secrets is None:
        return conn
    return apply_logo_secrets_to_conn(conn, secrets)
