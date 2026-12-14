"""Database execute + metadata — auth gateway / exfin-api.ts uyumlu.

Öncelik: MSSQL (Logo DB) → yoksa Logo REST execute.
Logo Object kullanılmaz (LOGO_OBJECT_ENABLED ayrı endpoint).
"""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.clients.logo_rest import LogoRestClient, LogoRestError, get_logo_client
from app.clients.mssql import MssqlClient, MssqlError, get_mssql_client
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant, mssql_kwargs_from_tenant
from app.models.schemas import (
    DBConnectionIn,
    ExecuteRequest,
    ExecuteResponse,
    TenantContext,
)

router = APIRouter(prefix="/api/v1/database", tags=["database"])

_connections: dict[str, dict[str, Any]] = {}


async def _execute_via_best_path(
    sql: str,
    *,
    tenant: TenantContext,
    mssql: MssqlClient,
    logo: LogoRestClient,
    firm_no: Optional[str] = None,
    period: Optional[str] = None,
    force_refresh: bool = False,
    cache_key: Optional[str] = None,
) -> dict[str, Any]:
    firm = firm_no or tenant.firm_no
    per = period or tenant.period
    conn_kwargs = mssql_kwargs_from_tenant(tenant)

    if mssql.configured or (conn_kwargs.get("host") and conn_kwargs.get("database")):
        try:
            # cache_key SQL içermeli — aksi halde aynı firma/dönemde tüm sorgular
            # birbirinin sonucunu döner (View Builder / SQL Lab kırılır).
            return await mssql.execute(
                sql,
                firm_no=firm,
                period=per,
                force_refresh=force_refresh,
                cache_key=cache_key,
                **conn_kwargs,
            )
        except MssqlError as e:
            # If REST is available, fall through; otherwise re-raise
            if not logo.configured and not tenant.logo_rest_base_url:
                raise HTTPException(status_code=e.status_code, detail=str(e)) from e

    if logo.configured or tenant.logo_rest_base_url:
        try:
            result = await logo.execute_sql(
                sql,
                firm_no=firm,
                period=per,
                force_refresh=force_refresh,
                cache_key=cache_key,
            )
            rows = result.get("data") if isinstance(result, dict) else []
            if not isinstance(rows, list):
                rows = []
            return {
                "status": "ok",
                "data": rows,
                "row_count": int(result.get("row_count", len(rows)))
                if isinstance(result, dict)
                else len(rows),
                "source": result.get("source", "logo_rest")
                if isinstance(result, dict)
                else "logo_rest",
                "firm_no": firm,
                "period": per,
            }
        except LogoRestError as e:
            raise HTTPException(status_code=e.status_code, detail=str(e)) from e

    raise HTTPException(
        status_code=503,
        detail=(
            "No MSSQL connection for this firm. "
            "Register via POST /api/v1/connections with X-Tenant-Code, "
            "or set MSSQL_* for single-tenant/dev fallback."
        ),
    )


@router.post("/execute", response_model=ExecuteResponse)
async def execute_post(
    body: ExecuteRequest,
    tenant: TenantContext = Depends(get_tenant),
    mssql: MssqlClient = Depends(get_mssql_client),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    sql = body.resolved_sql()
    if not sql:
        raise HTTPException(status_code=400, detail="query/sql required")
    result = await _execute_via_best_path(
        sql,
        tenant=tenant,
        mssql=mssql,
        logo=logo,
        firm_no=body.firm_no,
        period=body.period,
        force_refresh=body.force_refresh,
        cache_key=body.cache_key,
    )
    return ExecuteResponse(**{k: result[k] for k in ExecuteResponse.model_fields if k in result})


@router.get("/query/{database_type}")
async def execute_get(
    database_type: str,
    query: str = Query(...),
    tenant: TenantContext = Depends(get_tenant),
    mssql: MssqlClient = Depends(get_mssql_client),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    """exfin-api.ts: GET /database/query/MSSQLDatabase?query=..."""
    _ = database_type
    return await _execute_via_best_path(
        query, tenant=tenant, mssql=mssql, logo=logo
    )


@router.get("/tables")
async def tables(
    schema: str = Query(default="dbo"),
    tenant: TenantContext = Depends(get_tenant),
    mssql: MssqlClient = Depends(get_mssql_client),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    conn_kwargs = mssql_kwargs_from_tenant(tenant)
    if mssql.configured or (conn_kwargs.get("host") and conn_kwargs.get("database")):
        try:
            data = await mssql.list_tables(schema=schema, **conn_kwargs)
            return {"success": True, "data": data, "source": "mssql"}
        except MssqlError as e:
            if not logo.configured:
                raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    if logo.configured:
        try:
            data = await logo.metadata_tables(schema=schema)
            tables_list = data
            if isinstance(data, dict):
                tables_list = data.get("data") or data.get("tables") or data
            return {"success": True, "data": tables_list, "source": "logo_rest"}
        except LogoRestError as e:
            raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    raise HTTPException(
        status_code=503,
        detail="No MSSQL connection for this firm (register /api/v1/connections)",
    )


@router.get("/tables/{table}/columns")
async def table_columns(
    table: str,
    schema: str = Query(default="dbo"),
    tenant: TenantContext = Depends(get_tenant),
    mssql: MssqlClient = Depends(get_mssql_client),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    conn_kwargs = mssql_kwargs_from_tenant(tenant)
    if mssql.configured or (conn_kwargs.get("host") and conn_kwargs.get("database")):
        try:
            data = await mssql.list_columns(table=table, schema=schema, **conn_kwargs)
            return {"success": True, "data": data, "source": "mssql"}
        except MssqlError as e:
            if not logo.configured:
                raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    if logo.configured:
        try:
            data = await logo.metadata_columns(table=table)
            return {"success": True, "data": data, "source": "logo_rest"}
        except LogoRestError as e:
            raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    raise HTTPException(
        status_code=503,
        detail="No MSSQL connection for this firm (register /api/v1/connections)",
    )


@router.get("/connections")
async def list_connections(_: dict = Depends(require_auth)):
    safe = []
    for item in _connections.values():
        row = dict(item)
        if row.get("password"):
            row["password"] = "***"
        safe.append(row)
    return {"success": True, "connections": safe}


@router.post("/connections")
async def save_connection(body: DBConnectionIn, _: dict = Depends(require_auth)):
    item = {
        "name": body.Name,
        "type": body.Type,
        "host": body.Server,
        "port": body.Port,
        "database": body.Database,
        "username": body.Username,
        "password": body.Password,
    }
    _connections[body.Name] = item
    return {"success": True, "message": "saved", "name": body.Name}


@router.delete("/connections/{name}")
async def delete_connection(name: str, _: dict = Depends(require_auth)):
    _connections.pop(name, None)
    return {"success": True, "message": "deleted"}


@router.post("/connections/test")
async def test_connection(
    body: DBConnectionIn,
    mssql: MssqlClient = Depends(get_mssql_client),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    if body.Server and body.Database:
        try:
            result = await mssql.test_connection(host=body.Server, database=body.Database)
            return {"success": True, "mode": "mssql", **result}
        except MssqlError as e:
            return {"success": False, "mode": "mssql", "error": str(e)}
    if logo.configured:
        return {
            "success": True,
            "mode": "logo_rest",
            "message": "Logo REST configured — queries can run via gateway",
        }
    return {
        "success": False,
        "message": "Provide Server/Database for MSSQL test, or set LOGO_REST_BASE_URL",
    }
