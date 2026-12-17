"""Per-tenant/firma connection CRUD + test.

Kaynak: Postgres `logo_connections` + yerel `data/firm_connections.json`
(Setup WinForms ile aynı dosya) birleşik; şifreler `public_dict` ile maskelenir.
Boş store + allow_env → .env MSSQL fallback satırı.

Endpoints:
  GET/POST          /api/v1/connections
  GET               /api/v1/connections/discover-databases
  POST              /api/v1/connections/from-discovery
  POST              /api/v1/connections/test
  GET/PATCH/DELETE  /api/v1/connections/{id}
  GET/PUT/DELETE    /api/v1/tenants/{code}/connection
"""

from __future__ import annotations

import re
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.clients.connections import (
    ConnectionStore,
    ConnectionStoreError,
    get_connection_store,
)
from app.clients.mssql import MssqlClient, MssqlError, get_mssql_client
from app.middleware.auth import require_auth
from app.models.schemas import (
    FirmConnectionCreate,
    FirmConnectionTestRequest,
    FirmConnectionUpdate,
)

router = APIRouter(tags=["connections"])


def _public(conn) -> dict[str, Any]:
    return conn.public_dict()


def _tenant_code_from_db(database: str) -> str:
    code = re.sub(r"[^A-Za-z0-9_]+", "_", (database or "").strip().upper())
    code = re.sub(r"_+", "_", code).strip("_")
    return code[:64] or "DATASET"


class FromDiscoveryBody(BaseModel):
    """Kaynak profil kimlik bilgileriyle yeni DB profil(ler)i oluştur."""

    source_connection_id: str
    databases: list[str] = Field(default_factory=list)
    """Tek DB için kısayol (databases boşsa kullanılır)."""
    database: Optional[str] = None
    is_active: bool = True
    is_default: bool = False


@router.get("/api/v1/connections")
async def list_connections(
    include_inactive: bool = False,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    items = await store.list_connections(include_inactive=include_inactive)
    return {
        "success": True,
        "count": len(items),
        "connections": [_public(c) for c in items],
    }


@router.post("/api/v1/connections", status_code=201)
async def create_connection(
    body: FirmConnectionCreate,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    try:
        conn = await store.upsert(body.to_store_dict())
    except ConnectionStoreError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    return {"success": True, "message": "created", "connection": _public(conn)}


@router.get("/api/v1/connections/discover-databases")
async def discover_databases(
    connection_id: Optional[str] = None,
    tenant_code: Optional[str] = None,
    probe_logo: bool = True,
    store: ConnectionStore = Depends(get_connection_store),
    mssql: MssqlClient = Depends(get_mssql_client),
    _: dict = Depends(require_auth),
):
    """Mevcut SQL hesabıyla erişilebilir user DB’leri (şifre dönülmez).

    Varsayılan kaynak: connection_id / tenant_code / is_default / ilk aktif profil.
    """
    conn = None
    if connection_id:
        conn = await store.get_by_id(connection_id)
        # Hub mismatch: id başka API store’undan kalmış olabilir → tenant_code ile dene
        if not conn and tenant_code:
            conn = await store.get_by_tenant_code(
                tenant_code, include_inactive=True
            )
        if not conn:
            raise HTTPException(
                status_code=404,
                detail=(
                    "Connection not found — bu connection_id aktif Hub’da yok. "
                    "Hub API adresini kontrol edip profilleri yenileyin "
                    f"(id={str(connection_id)[:64]})."
                ),
            )
    elif tenant_code:
        conn = await store.get_by_tenant_code(tenant_code, include_inactive=True)
    else:
        items = await store.list_connections(include_inactive=False)
        conn = next((c for c in items if c.is_default), None) or (
            items[0] if items else None
        )
        if not conn:
            items = await store.list_connections(include_inactive=True)
            conn = items[0] if items else None

    if not conn or not conn.mssql_ready:
        raise HTTPException(
            status_code=400,
            detail=(
                "Keşif için kayıtlı MSSQL profili gerekli "
                "(connection_id veya Setup firm_connections)"
            ),
        )

    registered = {
        (c.mssql_database or "").strip().upper()
        for c in await store.list_connections(include_inactive=True)
        if c.mssql_database
    }

    try:
        found = await mssql.discover_databases(
            host=conn.mssql_host,
            database=conn.mssql_database,
            port=conn.mssql_port,
            user=conn.mssql_user,
            password=conn.mssql_password,
            driver=conn.mssql_driver,
            encrypt=conn.mssql_encrypt,
            trust_server_certificate=conn.mssql_trust_server_certificate,
            probe_logo=probe_logo,
        )
    except MssqlError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e

    for row in found:
        dbn = str(row.get("database") or "").upper()
        row["already_registered"] = dbn in registered
        row["suggested_tenant_code"] = _tenant_code_from_db(str(row.get("database") or ""))

    return {
        "success": True,
        "source_connection_id": conn.id,
        "source_tenant_code": conn.tenant_code,
        "source_host": conn.mssql_host,
        "source_database": conn.mssql_database,
        "count": len(found),
        "databases": found,
    }


@router.post("/api/v1/connections/from-discovery", status_code=201)
async def create_from_discovery(
    body: FromDiscoveryBody,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    """Kaynak profilin host/user/şifresiyle her seçili DB için firm_connections satırı."""
    source = await store.get_by_id(body.source_connection_id)
    if not source or not source.mssql_ready:
        raise HTTPException(
            status_code=404,
            detail=(
                "Connection not found — source_connection_id aktif Hub’da yok. "
                "Hub’ı doğrulayıp profilleri yenileyin "
                f"(id={str(body.source_connection_id)[:64]})."
            ),
        )

    dbs = [d.strip() for d in (body.databases or []) if d and str(d).strip()]
    if body.database and str(body.database).strip():
        dbs.append(str(body.database).strip())
    # unique preserve order
    seen: set[str] = set()
    uniq: list[str] = []
    for d in dbs:
        key = d.upper()
        if key in seen:
            continue
        seen.add(key)
        uniq.append(d)
    if not uniq:
        raise HTTPException(status_code=400, detail="databases required")

    created: list[dict[str, Any]] = []
    skipped: list[dict[str, Any]] = []
    existing = await store.list_connections(include_inactive=True)
    by_db = {(c.mssql_database or "").strip().upper(): c for c in existing if c.mssql_database}

    for db_name in uniq:
        key = db_name.upper()
        if key in by_db:
            skipped.append(
                {
                    "database": db_name,
                    "reason": "already_registered",
                    "connection_id": by_db[key].id,
                    "tenant_code": by_db[key].tenant_code,
                }
            )
            continue
        code = _tenant_code_from_db(db_name)
        # tenant_code çakışırsa DB adını kullan / suffix
        used_codes = {c.tenant_code for c in existing}
        base = code
        n = 2
        while code in used_codes:
            code = f"{base}_{n}"[:64]
            n += 1
        opts = dict(source.mssql_options or {})
        opts["description"] = f"{db_name} (keşif)"
        opts.setdefault("integration_type", "TigerWings")
        opts.setdefault("db_type", "SqlServer")
        payload = {
            "tenant_code": code,
            "name": db_name,
            "firm_no": source.firm_no or "001",
            "period": source.period or "01",
            "mssql_host": source.mssql_host,
            "mssql_port": source.mssql_port,
            "mssql_database": db_name,
            "mssql_user": source.mssql_user,
            "mssql_password": source.mssql_password,
            "mssql_driver": source.mssql_driver,
            "mssql_encrypt": source.mssql_encrypt,
            "mssql_trust_server_certificate": source.mssql_trust_server_certificate,
            "mssql_options": opts,
            "api_base_url": source.api_base_url or "",
            "is_active": body.is_active,
            "is_default": body.is_default and len(created) == 0,
        }
        try:
            conn = await store.upsert(payload)
        except ConnectionStoreError as e:
            skipped.append({"database": db_name, "reason": str(e)})
            continue
        existing.append(conn)
        by_db[key] = conn
        created.append(_public(conn))

    return {
        "success": True,
        "created_count": len(created),
        "skipped_count": len(skipped),
        "connections": created,
        "skipped": skipped,
    }


@router.get("/api/v1/connections/{connection_id}")
async def get_connection(
    connection_id: str,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    conn = await store.get_by_id(connection_id)
    if not conn:
        raise HTTPException(
            status_code=404,
            detail=(
                "Connection not found — id aktif Hub store’unda yok "
                "(Hub URL / marjan.lanly.app vs LAN API uyuşmazlığı olabilir)."
            ),
        )
    return {"success": True, "connection": _public(conn)}


@router.patch("/api/v1/connections/{connection_id}")
async def patch_connection(
    connection_id: str,
    body: FirmConnectionUpdate,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    existing = await store.get_by_id(connection_id)
    if not existing:
        raise HTTPException(
            status_code=404,
            detail=(
                "Connection not found — id aktif Hub store’unda yok "
                "(Hub değiştirildiyse profilleri yenileyin)."
            ),
        )
    payload = {"id": connection_id, "tenant_code": existing.tenant_code}
    payload.update(body.to_store_dict())
    try:
        conn = await store.upsert(payload)
    except ConnectionStoreError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    return {"success": True, "message": "updated", "connection": _public(conn)}


@router.delete("/api/v1/connections/{connection_id}")
async def delete_connection(
    connection_id: str,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    ok = await store.delete(connection_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Connection not found")
    return {"success": True, "message": "deleted", "id": connection_id}


@router.get("/api/v1/tenants/{code}/connection")
async def get_tenant_connection(
    code: str,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    conn = await store.get_by_tenant_code(code, include_inactive=True)
    if not conn:
        raise HTTPException(
            status_code=404,
            detail=f"No connection registered for tenant_code={code.upper()}",
        )
    return {"success": True, "connection": _public(conn)}


@router.put("/api/v1/tenants/{code}/connection")
async def put_tenant_connection(
    code: str,
    body: FirmConnectionCreate,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    payload = body.to_store_dict()
    payload["tenant_code"] = code.strip().upper()
    try:
        conn = await store.upsert(payload)
    except ConnectionStoreError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    return {"success": True, "message": "upserted", "connection": _public(conn)}


@router.delete("/api/v1/tenants/{code}/connection")
async def delete_tenant_connection(
    code: str,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    conn = await store.get_by_tenant_code(code, include_inactive=True)
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
    await store.delete(conn.id)
    return {"success": True, "message": "deleted", "tenant_code": code.upper()}


async def _run_connection_test(
    body: FirmConnectionTestRequest,
    store: ConnectionStore,
    mssql: MssqlClient,
) -> dict[str, Any]:
    host: Optional[str] = None
    database: Optional[str] = None
    port: Optional[int] = None
    user: Optional[str] = None
    password: Optional[str] = None
    driver: Optional[str] = None
    encrypt: Optional[bool] = None
    trust: Optional[bool] = None
    connection_id: Optional[str] = body.connection_id

    if body.mssql:
        host = body.mssql.host
        database = body.mssql.database
        port = body.mssql.port
        user = body.mssql.username
        password = body.mssql.password
        driver = body.mssql.driver
        encrypt = body.mssql.encrypt
        trust = body.mssql.trust_server_certificate
    elif body.mssql_host and body.mssql_database:
        host = body.mssql_host
        database = body.mssql_database
        port = body.mssql_port
        user = body.mssql_user
        password = body.mssql_password
        driver = body.mssql_driver
        encrypt = body.mssql_encrypt
        trust = body.mssql_trust_server_certificate
    else:
        conn = None
        if connection_id:
            conn = await store.get_by_id(connection_id)
        elif body.tenant_code:
            conn = await store.get_by_tenant_code(body.tenant_code)
        if not conn:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Provide mssql{host,database} or connection_id / tenant_code "
                    "of a registered connection"
                ),
            )
        connection_id = conn.id
        host = conn.mssql_host
        database = conn.mssql_database
        port = conn.mssql_port
        user = conn.mssql_user
        password = conn.mssql_password
        driver = conn.mssql_driver
        encrypt = conn.mssql_encrypt
        trust = conn.mssql_trust_server_certificate

    try:
        result = await mssql.test_connection(
            host=host,
            database=database,
            port=port,
            user=user,
            password=password,
            driver=driver,
            encrypt=encrypt,
            trust_server_certificate=trust,
        )
        if connection_id and connection_id != "env-fallback":
            await store.mark_test(connection_id, True)
        return {
            "success": True,
            "mode": "mssql",
            "connection_id": connection_id,
            "host": host,
            "database": database,
            **{k: v for k, v in result.items() if k != "success"},
        }
    except MssqlError as e:
        if connection_id and connection_id != "env-fallback":
            await store.mark_test(connection_id, False)
        return {
            "success": False,
            "mode": "mssql",
            "connection_id": connection_id,
            "host": host,
            "database": database,
            "error": str(e),
        }


@router.post("/api/v1/connections/test")
async def test_connection(
    body: FirmConnectionTestRequest,
    store: ConnectionStore = Depends(get_connection_store),
    mssql: MssqlClient = Depends(get_mssql_client),
    _: dict = Depends(require_auth),
):
    return await _run_connection_test(body, store, mssql)
