"""List LOGO ERP application users from MSSQL (for BI account sync)."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from app.clients.mssql import MssqlClient, MssqlError, get_mssql_client
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant, mssql_kwargs_from_tenant
from app.models.schemas import TenantContext

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/logo", tags=["logo-users"])

# Ordered candidate queries — first success with rows wins.
# L_USERS ACTIVE: bazı kurulumlarda 1=aktif, bazılarında 0=aktif → filtre gevşek.
_USER_QUERIES: list[str] = [
    """
    SELECT TOP 500
      LTRIM(RTRIM(CAST(CODE AS nvarchar(64)))) AS usercode,
      LTRIM(RTRIM(CAST(ISNULL(NAME, CODE) AS nvarchar(200)))) AS name,
      LTRIM(RTRIM(CAST(ISNULL(EMAIL, '') AS nvarchar(200)))) AS email
    FROM L_USERS WITH (NOLOCK)
    WHERE LTRIM(RTRIM(CAST(CODE AS nvarchar(64)))) <> ''
    ORDER BY CODE
    """,
    """
    SELECT TOP 500
      LTRIM(RTRIM(CAST(SPECODE AS nvarchar(64)))) AS usercode,
      LTRIM(RTRIM(CAST(ISNULL(DEFINITION_, SPECODE) AS nvarchar(200)))) AS name,
      '' AS email
    FROM LG_SLSMAN WITH (NOLOCK)
    WHERE LTRIM(RTRIM(CAST(SPECODE AS nvarchar(64)))) <> ''
    ORDER BY SPECODE
    """,
    """
    SELECT TOP 500
      LTRIM(RTRIM(CAST(NR AS nvarchar(64)))) AS usercode,
      LTRIM(RTRIM(CAST(ISNULL(NAME, CAST(NR AS nvarchar(64))) AS nvarchar(200)))) AS name,
      '' AS email
    FROM NRUSERS WITH (NOLOCK)
    WHERE LTRIM(RTRIM(CAST(NR AS nvarchar(64)))) <> ''
    ORDER BY NR
    """,
    """
    SELECT TOP 500
      LTRIM(RTRIM(CAST(CODE AS nvarchar(64)))) AS usercode,
      LTRIM(RTRIM(CAST(ISNULL(NAME, CODE) AS nvarchar(200)))) AS name,
      '' AS email
    FROM L_CAPIUSER WITH (NOLOCK)
    WHERE LTRIM(RTRIM(CAST(CODE AS nvarchar(64)))) <> ''
    ORDER BY CODE
    """,
]


def _normalize_rows(rows: list[dict[str, Any]]) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    seen: set[str] = set()
    for r in rows:
        code = str(
            r.get("usercode") or r.get("USERCODE") or r.get("code") or r.get("CODE") or ""
        ).strip()
        if not code:
            continue
        key = code.lower()
        if key in seen:
            continue
        seen.add(key)
        name = str(r.get("name") or r.get("NAME") or code).strip() or code
        email = str(r.get("email") or r.get("EMAIL") or "").strip()
        out.append({"usercode": code, "name": name, "email": email})
    return out


@router.get("/users")
async def list_logo_users(
    tenant: TenantContext = Depends(get_tenant),
    mssql: MssqlClient = Depends(get_mssql_client),
    _: dict = Depends(require_auth),
):
    """Return LOGO users from the active MSSQL connection for BI sync."""
    conn_kwargs = mssql_kwargs_from_tenant(tenant)
    if not (mssql.configured or (conn_kwargs.get("host") and conn_kwargs.get("database"))):
        raise HTTPException(
            status_code=503,
            detail="MSSQL bağlantısı yok — önce /connections üzerinden kaydedin",
        )

    last_err: str | None = None
    for sql in _USER_QUERIES:
        try:
            result = await mssql.execute(
                sql,
                firm_no=tenant.firm_no,
                period=tenant.period,
                force_refresh=True,
                cache_key=None,
                **conn_kwargs,
            )
            rows = result.get("data") if isinstance(result, dict) else []
            if not isinstance(rows, list):
                rows = []
            users = _normalize_rows(rows)
            if users:
                return {
                    "success": True,
                    "users": users,
                    "count": len(users),
                    "source": "mssql",
                }
            # Tablo var ama boş — sonraki adaya geç (L_USERS boş, LG_SLSMAN dolu olabilir)
        except MssqlError as e:
            last_err = str(e)
            logger.info("logo users query skipped: %s", e)
            continue
        except Exception as e:  # noqa: BLE001
            last_err = str(e)
            logger.info("logo users query failed: %s", e)
            continue

    raise HTTPException(
        status_code=404,
        detail=(
            "LOGO kullanıcı tablosu bulunamadı veya boş "
            "(L_USERS / LG_SLSMAN / NRUSERS / L_CAPIUSER). "
            f"Son hata: {last_err or 'bilinmiyor'}"
        ),
    )
