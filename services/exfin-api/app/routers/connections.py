"""Per-tenant/firma connection CRUD + test.

Endpoints:
  GET/POST          /api/v1/connections
  GET/PATCH/DELETE  /api/v1/connections/{id}
  GET/PUT/DELETE    /api/v1/tenants/{code}/connection
  POST              /api/v1/connections/test
"""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException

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


@router.get("/api/v1/connections/{connection_id}")
async def get_connection(
    connection_id: str,
    store: ConnectionStore = Depends(get_connection_store),
    _: dict = Depends(require_auth),
):
    conn = await store.get_by_id(connection_id)
    if not conn:
        raise HTTPException(status_code=404, detail="Connection not found")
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
        raise HTTPException(status_code=404, detail="Connection not found")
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


@router.post("/api/v1/connections/test")
async def test_connection(
    body: FirmConnectionTestRequest,
    store: ConnectionStore = Depends(get_connection_store),
    mssql: MssqlClient = Depends(get_mssql_client),
    _: dict = Depends(require_auth),
):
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
