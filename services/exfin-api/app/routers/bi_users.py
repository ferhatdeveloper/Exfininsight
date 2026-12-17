"""BI kullanıcı listesi / LOGO sync — Hub JWT + Postgres (auth gateway olmadan).

Entegrasyonlar → Kullanıcılar sekmesi logo_hub oturumunda AUTH_URL'e
bağımlı kalmasın diye aynı PG `users` tablosunu Hub üzerinden yönetir.
"""

from __future__ import annotations

import logging
import re
import uuid
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.clients.mssql import MssqlClient, get_mssql_client
from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant, mssql_kwargs_from_tenant
from app.models.schemas import TenantContext
from app.routers.logo_users import _USER_QUERIES, _normalize_rows

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/bi", tags=["bi-users"])

# bcrypt cost 10 — plaintext "142536" (auth DEFAULT_BI_PASSWORD ile aynı)
_DEFAULT_BI_PASSWORD = "142536"
_DEFAULT_BI_PASSWORD_HASH = (
    "$2b$10$p7yXJzxQFlUwd7Q1T5s8Ee2/OmyorBZxxpy/vAwFZD5L/z7k8M0e6"
)

_UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.I,
)


class SyncLogoBody(BaseModel):
    users: Optional[list[dict[str, Any]]] = None
    reset_passwords: bool = False


class PatchUserBody(BaseModel):
    is_active: Optional[bool] = None
    name: Optional[str] = None
    reset_password: Optional[bool] = None
    report_role_id: Optional[str] = Field(default=None)


def _is_admin(identity: dict) -> bool:
    role = str(identity.get("role") or identity.get("app_role") or "").lower()
    app_role = str(
        (identity.get("claims") or {}).get("app_role")
        or identity.get("app_role")
        or ""
    ).lower()
    sub = str(identity.get("sub") or "").strip().upper()
    if role in {"exfin_admin", "tenant_admin", "platform_superadmin", "admin"}:
        return True
    if app_role in {"tenant_admin", "platform_superadmin", "admin"}:
        return True
    # Logo klasik ADMIN hesabı — Entegrasyonlar yönetimi
    if sub == "ADMIN":
        return True
    return False


def _norm_email(usercode: str, email: Any = None) -> str:
    raw = str(email or "").strip().lower()
    if raw and "@" in raw:
        return raw
    code = re.sub(r"[^a-z0-9._-]+", "_", str(usercode or "").strip().lower())
    return f"{code or 'user'}@logo.local"


async def _pg_connect(settings: Settings):
    url = (settings.pg_url or "").strip()
    if not url:
        raise HTTPException(
            status_code=503,
            detail="POSTGRES_URL yok — BI kullanıcıları için Postgres gerekli",
        )
    try:
        import asyncpg  # type: ignore
    except ImportError as e:
        raise HTTPException(status_code=503, detail="asyncpg yok") from e
    return await asyncpg.connect(url)


async def _ensure_tenant_id(
    conn,
    *,
    tenant: TenantContext,
    identity: dict,
) -> str:
    """JWT / connection tenant_id veya firm_code → tenants.id (yoksa oluştur)."""
    candidates = [
        identity.get("tenant_id"),
        (identity.get("claims") or {}).get("tenant_id"),
        tenant.tenant_id,
    ]
    for c in candidates:
        s = str(c or "").strip()
        if s and _UUID_RE.match(s):
            exists = await conn.fetchval("SELECT 1 FROM tenants WHERE id = $1::uuid", s)
            if exists:
                return s

    code = (
        str(tenant.firm_code or identity.get("firm_code") or "").strip().upper()
        or "DEFAULT"
    )
    row = await conn.fetchrow(
        "SELECT id FROM tenants WHERE lower(code) = lower($1)",
        code,
    )
    if row:
        return str(row["id"])

    name = code
    tid = await conn.fetchval(
        """
        INSERT INTO tenants (code, name, status, logo_firm_no, default_period, plan)
        VALUES ($1, $2, 'active', $3, $4, 'standard')
        ON CONFLICT (code) DO UPDATE SET updated_at = NOW()
        RETURNING id
        """,
        code,
        name,
        str(tenant.firm_no or "001"),
        str(tenant.period or "01"),
    )
    return str(tid)


async def _fetch_logo_users(
    mssql: MssqlClient,
    tenant: TenantContext,
) -> list[dict[str, str]]:
    conn_kwargs = mssql_kwargs_from_tenant(tenant)
    if not (mssql.configured or (conn_kwargs.get("host") and conn_kwargs.get("database"))):
        raise HTTPException(
            status_code=503,
            detail="MSSQL bağlantısı yok — önce Entegrasyonlar’dan kaydedin",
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
                return users
        except Exception as e:  # noqa: BLE001
            last_err = str(e)
            logger.info("bi sync logo query skipped: %s", e)
            continue
    raise HTTPException(
        status_code=404,
        detail=(
            "LOGO kullanıcı tablosu bulunamadı (L_USERS / LG_SLSMAN / NRUSERS). "
            f"Son hata: {last_err or 'bilinmiyor'}"
        ),
    )


def _row_to_user(r: Any) -> dict[str, Any]:
    return {
        "id": str(r["id"]),
        "email": r["email"],
        "name": r["name"],
        "role": r["role"],
        "firm_no": r["firm_no"],
        "tenant_id": str(r["tenant_id"]) if r["tenant_id"] else None,
        "is_active": bool(r["is_active"]),
        "logo_usercode": r["logo_usercode"],
        "source": r["source"],
        "report_role_id": str(r["report_role_id"]) if r.get("report_role_id") else None,
        "report_role_code": r.get("report_role_code"),
        "report_role_name": r.get("report_role_name"),
        "created_at": r["created_at"].isoformat() if r.get("created_at") else None,
        "updated_at": r["updated_at"].isoformat() if r.get("updated_at") else None,
    }


@router.get("/users")
async def list_bi_users(
    tenant: TenantContext = Depends(get_tenant),
    identity: dict = Depends(require_auth),
    settings: Settings = Depends(get_settings),
):
    if not _is_admin(identity):
        raise HTTPException(status_code=403, detail="Admin only")
    conn = await _pg_connect(settings)
    try:
        tenant_id = await _ensure_tenant_id(conn, tenant=tenant, identity=identity)
        rows = await conn.fetch(
            """
            SELECT u.id, u.email, u.name, u.role, u.firm_no, u.tenant_id, u.is_active,
                   u.logo_usercode, u.source, u.report_role_id, u.created_at, u.updated_at,
                   rr.code AS report_role_code, rr.name AS report_role_name
            FROM users u
            LEFT JOIN report_roles rr ON rr.id = u.report_role_id
            WHERE u.tenant_id = $1::uuid
            ORDER BY u.is_active DESC, u.name NULLS LAST, u.email
            """,
            tenant_id,
        )
        return {"users": [_row_to_user(r) for r in rows], "tenant_id": tenant_id}
    finally:
        await conn.close()


@router.post("/users/sync-logo")
async def sync_logo_users(
    body: SyncLogoBody,
    tenant: TenantContext = Depends(get_tenant),
    identity: dict = Depends(require_auth),
    settings: Settings = Depends(get_settings),
    mssql: MssqlClient = Depends(get_mssql_client),
):
    if not _is_admin(identity):
        raise HTTPException(status_code=403, detail="Admin only")

    logo_users = body.users if isinstance(body.users, list) else None
    if logo_users is None:
        logo_users = await _fetch_logo_users(mssql, tenant)

    # Oturumdaki Logo kullanıcısını (ADMIN) listeye ekle — tabloda yoksa bile görünsün
    sub = str(identity.get("sub") or "").strip()
    if sub:
        codes = {
            str(u.get("usercode") or u.get("code") or "").strip().lower()
            for u in logo_users
        }
        if sub.lower() not in codes:
            logo_users = [
                {
                    "usercode": sub,
                    "name": str(
                        identity.get("name")
                        or (identity.get("claims") or {}).get("name")
                        or sub
                    ),
                    "email": "",
                },
                *logo_users,
            ]

    conn = await _pg_connect(settings)
    try:
        tenant_id = await _ensure_tenant_id(conn, tenant=tenant, identity=identity)
        firm_no = str(tenant.firm_no or "001")
        created = updated = skipped = 0
        results: list[dict[str, Any]] = []

        for u in logo_users:
            code = str(u.get("usercode") or u.get("code") or "").strip()
            if not code:
                skipped += 1
                continue
            email = _norm_email(code, u.get("email"))
            name = str(u.get("name") or code).strip() or code
            # ADMIN → tenant_admin + aktif (yönetim hesabı)
            is_admin_code = code.upper() == "ADMIN"
            role = "tenant_admin" if is_admin_code else "user"
            try:
                existing = await conn.fetchrow(
                    """
                    SELECT id FROM users
                    WHERE tenant_id = $1::uuid AND (
                      lower(logo_usercode) = lower($2)
                      OR lower(email) = lower($3)
                    )
                    LIMIT 1
                    """,
                    tenant_id,
                    code,
                    email,
                )
                if existing:
                    if body.reset_passwords:
                        await conn.execute(
                            """
                            UPDATE users SET
                              name = $1,
                              logo_usercode = $2,
                              source = 'logo_sync',
                              role = CASE WHEN $5 THEN 'tenant_admin' ELSE role END,
                              password_hash = $3,
                              updated_at = NOW()
                            WHERE id = $4::uuid AND tenant_id = $6::uuid
                            """,
                            name,
                            code,
                            _DEFAULT_BI_PASSWORD_HASH,
                            str(existing["id"]),
                            is_admin_code,
                            tenant_id,
                        )
                    else:
                        await conn.execute(
                            """
                            UPDATE users SET
                              name = $1,
                              logo_usercode = $2,
                              source = 'logo_sync',
                              role = CASE WHEN $4 THEN 'tenant_admin' ELSE role END,
                              updated_at = NOW()
                            WHERE id = $3::uuid AND tenant_id = $5::uuid
                            """,
                            name,
                            code,
                            str(existing["id"]),
                            is_admin_code,
                            tenant_id,
                        )
                    updated += 1
                    results.append(
                        {"usercode": code, "action": "updated", "id": str(existing["id"])}
                    )
                else:
                    new_id = uuid.uuid4()
                    await conn.execute(
                        """
                        INSERT INTO users (
                          id, email, password_hash, name, role, firm_no, tenant_id,
                          is_active, logo_usercode, source
                        ) VALUES (
                          $1::uuid, $2, $3, $4, $5, $6, $7::uuid, $8, $9, 'logo_sync'
                        )
                        """,
                        str(new_id),
                        email,
                        _DEFAULT_BI_PASSWORD_HASH,
                        name,
                        role,
                        firm_no,
                        tenant_id,
                        True if is_admin_code else False,
                        code,
                    )
                    created += 1
                    results.append(
                        {
                            "usercode": code,
                            "action": "created",
                            "id": str(new_id),
                            "is_active": bool(is_admin_code),
                        }
                    )
            except Exception as e:  # noqa: BLE001
                skipped += 1
                results.append({"usercode": code, "action": "error", "error": str(e)})
                logger.warning("bi sync user %s failed: %s", code, e)

        return {
            "success": True,
            "created": created,
            "updated": updated,
            "skipped": skipped,
            "default_password": _DEFAULT_BI_PASSWORD,
            "tenant_id": tenant_id,
            "note": "Yeni kullanıcılar pasif (ADMIN aktif); varsayılan şifre 142536.",
            "results": results,
        }
    finally:
        await conn.close()


@router.patch("/users/{user_id}")
async def patch_bi_user(
    user_id: str,
    body: PatchUserBody,
    tenant: TenantContext = Depends(get_tenant),
    identity: dict = Depends(require_auth),
    settings: Settings = Depends(get_settings),
):
    if not _is_admin(identity):
        raise HTTPException(status_code=403, detail="Admin only")
    raw = body.model_dump(exclude_unset=True)
    if not raw:
        raise HTTPException(status_code=400, detail="No changes")
    conn = await _pg_connect(settings)
    try:
        tenant_id = await _ensure_tenant_id(conn, tenant=tenant, identity=identity)
        sets: list[str] = ["updated_at = NOW()"]
        vals: list[Any] = []
        n = 1
        if "is_active" in raw:
            sets.append(f"is_active = ${n}")
            vals.append(bool(raw["is_active"]))
            n += 1
        if "name" in raw:
            sets.append(f"name = ${n}")
            vals.append(str(raw["name"]))
            n += 1
        if raw.get("reset_password"):
            sets.append(f"password_hash = ${n}")
            vals.append(_DEFAULT_BI_PASSWORD_HASH)
            n += 1
        if "report_role_id" in raw:
            rid = raw["report_role_id"]
            if rid:
                sets.append(f"report_role_id = ${n}::uuid")
                vals.append(str(rid))
                n += 1
            else:
                sets.append("report_role_id = NULL")
        vals.extend([user_id, tenant_id])
        row = await conn.fetchrow(
            f"""
            UPDATE users SET {', '.join(sets)}
            WHERE id = ${n}::uuid AND tenant_id = ${n + 1}::uuid
            RETURNING id, email, name, role, firm_no, tenant_id, is_active,
                      logo_usercode, source, report_role_id, created_at, updated_at
            """,
            *vals,
        )
        if not row:
            raise HTTPException(status_code=404, detail="User not found")
        return _row_to_user(row)
    finally:
        await conn.close()
