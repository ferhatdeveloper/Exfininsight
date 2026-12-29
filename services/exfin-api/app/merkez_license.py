"""RetailEX merkez tenant_registry — lisans / max_users okuma + seat sayacı."""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Any, Optional
from urllib.parse import quote

import httpx

logger = logging.getLogger("exfin-api.merkez_license")

DEFAULT_MERKEZ = "https://api.retailex.app/merkez"

# firm_code -> { username_lower -> expires_epoch }
_SEATS: dict[str, dict[str, float]] = {}


@dataclass
class MerkezLicense:
    code: str
    display_name: str = ""
    is_active: bool = True
    max_users: int = 5
    license_expiry: Optional[date] = None
    exfin_api_url: Optional[str] = None
    firm_locked: bool = False


def _normalize_code(code: str) -> str:
    return "".join(
        ch for ch in (code or "").strip().lower() if ch.isalnum() or ch in "._-"
    )


def _ilike_exact(code: str) -> str:
    """PostgREST ilike tam eşleşme; `_` `%` `*` joker kaçışı."""
    return (
        (code or "")
        .replace("\\", "\\\\")
        .replace("%", "\\%")
        .replace("_", "\\_")
        .replace("*", "\\*")
    )


def _pick_license_row(rows: list[Any], code: str) -> Optional[dict[str, Any]]:
    wanted = (code or "").strip().lower()
    dict_rows = [row for row in rows if isinstance(row, dict)]
    for row in dict_rows:
        if str(row.get("code") or "").strip() == code:
            return row
    for row in dict_rows:
        if str(row.get("code") or "").strip().lower() == wanted:
            return row
    return None


def _finalize_merkez_base(url: str) -> str:
    s = (url or "").strip().rstrip("/")
    if not s:
        return DEFAULT_MERKEZ
    if not s.startswith(("http://", "https://")):
        s = "https://" + s
    try:
        from urllib.parse import urlparse

        u = urlparse(s)
        if u.hostname == "api.retailex.app" and (u.path in ("", "/")):
            return DEFAULT_MERKEZ
    except Exception:
        pass
    return s.rstrip("/")


def _parse_expiry(raw: Any) -> Optional[date]:
    if raw is None:
        return None
    s = str(raw).strip()
    if not s:
        return None
    try:
        if "T" in s:
            return datetime.fromisoformat(s.replace("Z", "+00:00")).date()
        return date.fromisoformat(s[:10])
    except Exception:
        return None


async def fetch_merkez_license(
    firm_code: str,
    *,
    merkez_rest_url: str = "",
    timeout: float = 8.0,
) -> Optional[MerkezLicense]:
    code = _normalize_code(firm_code)
    if len(code) < 2:
        return None
    base = _finalize_merkez_base(merkez_rest_url)
    select = (
        "select=code,display_name,is_active,max_users,license_expiry,"
        "exfin_api_url,insight_api_url,firm_locked"
    )
    url = f"{base}/tenant_registry?code=eq.{quote(code)}&{select}"
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            res = await client.get(url, headers={"Accept": "application/json"})
            if res.status_code != 200:
                logger.debug("merkez license HTTP %s: %s", res.status_code, res.text[:200])
                return None
            rows = res.json()
            row = _pick_license_row(rows if isinstance(rows, list) else [], code)
            if row is None:
                # Hub tenant_code küçük harf; merkez kaydı BESTCOM gibi büyük harf olabilir.
                ci_url = (
                    f"{base}/tenant_registry?code=ilike.{quote(_ilike_exact(code))}&{select}"
                )
                ci_res = await client.get(ci_url, headers={"Accept": "application/json"})
                if ci_res.status_code != 200:
                    logger.debug(
                        "merkez license ilike HTTP %s: %s",
                        ci_res.status_code,
                        ci_res.text[:200],
                    )
                    return None
                ci_rows = ci_res.json()
                row = _pick_license_row(ci_rows if isinstance(ci_rows, list) else [], code)
        if row is None:
            return None
        max_users = row.get("max_users")
        try:
            max_u = int(max_users) if max_users is not None else 5
        except (TypeError, ValueError):
            max_u = 5
        if max_u < 1:
            max_u = 5
        exfin = (row.get("exfin_api_url") or row.get("insight_api_url") or "") or None
        return MerkezLicense(
            code=str(row.get("code") or code),
            display_name=str(row.get("display_name") or ""),
            is_active=row.get("is_active") is not False,
            max_users=max_u,
            license_expiry=_parse_expiry(row.get("license_expiry")),
            exfin_api_url=str(exfin).rstrip("/") if exfin else None,
            firm_locked=bool(row.get("firm_locked")),
        )
    except Exception as e:  # noqa: BLE001
        logger.debug("merkez license skip: %s", type(e).__name__)
        return None


def license_block_reason(lic: MerkezLicense) -> Optional[str]:
    if not lic.is_active:
        return "Bu Server Code pasif (merkez)."
    if lic.license_expiry is not None and lic.license_expiry < date.today():
        return f"Lisans suresi dolmus ({lic.license_expiry.isoformat()})."
    return None


def _purge_expired(firm: str) -> None:
    now = time.time()
    seats = _SEATS.get(firm)
    if not seats:
        return
    dead = [u for u, exp in seats.items() if exp <= now]
    for u in dead:
        seats.pop(u, None)
    if not seats:
        _SEATS.pop(firm, None)


def active_seat_count(firm_code: str) -> int:
    firm = _normalize_code(firm_code)
    _purge_expired(firm)
    return len(_SEATS.get(firm, {}))


def try_acquire_seat(
    firm_code: str,
    username: str,
    *,
    max_users: int,
    ttl_sec: int = 86400,
) -> tuple[bool, str]:
    """Ayni kullanici yeniden giriste koltuk yenilenir; yeni kullanici limitle sinirli."""
    firm = _normalize_code(firm_code)
    user = (username or "").strip().lower()
    if not firm or not user:
        return False, "Kullanici / firma gecersiz."
    _purge_expired(firm)
    seats = _SEATS.setdefault(firm, {})
    now = time.time()
    if user in seats:
        seats[user] = now + ttl_sec
        return True, "ok"
    if len(seats) >= max(1, int(max_users)):
        return (
            False,
            f"Kullanici hakki dolu (max_users={max_users}). Merkezden artirin.",
        )
    seats[user] = now + ttl_sec
    return True, "ok"


def release_seat(firm_code: str, username: str) -> None:
    firm = _normalize_code(firm_code)
    user = (username or "").strip().lower()
    seats = _SEATS.get(firm)
    if seats and user in seats:
        seats.pop(user, None)
        if not seats:
            _SEATS.pop(firm, None)
