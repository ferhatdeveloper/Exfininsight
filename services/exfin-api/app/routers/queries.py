"""
Sorgu HAVUZU API.

- Liste / detay / çalıştır → yalnızca havuz + MSSQL (+ cache)
- Logo Object bu router'da HİÇ çağrılmaz
"""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.clients.catalog import CatalogService, get_catalog
from app.clients.mssql import MssqlClient, MssqlError, get_mssql_client
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant, mssql_kwargs_from_tenant
from app.models.schemas import (
    CatalogRunRequest,
    CatalogRunResponse,
    TenantContext,
)

router = APIRouter(prefix="/api/v1", tags=["queries"])


@router.get("/queries")
@router.get("/logo/queries")
@router.get("/queries/pool")
async def list_queries(
    catalog: CatalogService = Depends(get_catalog),
    _: dict = Depends(require_auth),
):
    """Havuzdaki tüm katalog sorgularını listeler (Object yok)."""
    return await catalog.list_queries()


@router.get("/queries/_meta/runtime")
async def pool_runtime_meta(_: dict = Depends(require_auth)):
    return {
        "pool": True,
        "runtime": "mssql_only",
        "logo_object_on_run": False,
        "message": (
            "Havuz sorguları yalnızca MSSQL (+ cache) ile çalışır. "
            "Logo Object her istekte çağrılmaz; Object yalnızca opsiyonel "
            "admin generate/refresh için (LOGO_OBJECT_ENABLED)."
        ),
        "local_mirror": False,
        "realtime": "sse_cache",
        "endpoints": {
            "list": "GET /api/v1/queries",
            "get": "GET /api/v1/queries/{id}",
            "run_get": "GET /api/v1/queries/{id}/run",
            "run_post": "POST /api/v1/queries/{id}/run",
            "raw_sql": "POST /api/v1/database/execute",
            "sse": "GET /api/v1/realtime/events",
            "invalidate": "POST /api/v1/realtime/invalidate",
        },
    }


@router.get("/queries/{query_id}")
@router.get("/logo/queries/{query_id}")
async def get_query(
    query_id: str,
    catalog: CatalogService = Depends(get_catalog),
    _: dict = Depends(require_auth),
):
    item = await catalog.get_query(query_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"Query not found in pool: {query_id}")
    return {"success": True, "pool": True, "runtime": "mssql_only", "data": item}


@router.get("/queries/{query_id}/run")
@router.get("/logo/queries/{query_id}/run")
async def run_query_get(
    query_id: str,
    firm_no: Optional[str] = Query(default=None),
    period: Optional[str] = Query(default=None),
    date_from: Optional[str] = Query(default=None, alias="BaslangicTarihi"),
    date_to: Optional[str] = Query(default=None, alias="BitisTarihi"),
    date_from_alt: Optional[str] = Query(default=None, alias="date_from"),
    date_to_alt: Optional[str] = Query(default=None, alias="date_to"),
    force_refresh: bool = Query(default=False),
    tenant: TenantContext = Depends(get_tenant),
    catalog: CatalogService = Depends(get_catalog),
    mssql: MssqlClient = Depends(get_mssql_client),
    _: dict = Depends(require_auth),
):
    """Havuz sorgusunu MSSQL ile çalıştırır — Logo Object çağrılmaz."""
    return await _run_pool_query(
        query_id=query_id,
        firm_no=firm_no or tenant.firm_no,
        period=period or tenant.period,
        date_from=date_from or date_from_alt,
        date_to=date_to or date_to_alt,
        force_refresh=force_refresh,
        params=None,
        tenant=tenant,
        catalog=catalog,
        mssql=mssql,
    )


@router.post("/queries/{query_id}/run", response_model=CatalogRunResponse)
@router.post("/logo/queries/{query_id}/run", response_model=CatalogRunResponse)
async def run_query_post(
    query_id: str,
    body: CatalogRunRequest,
    tenant: TenantContext = Depends(get_tenant),
    catalog: CatalogService = Depends(get_catalog),
    mssql: MssqlClient = Depends(get_mssql_client),
    _: dict = Depends(require_auth),
):
    """Havuz sorgusunu MSSQL ile çalıştırır — Logo Object çağrılmaz."""
    return await _run_pool_query(
        query_id=query_id,
        firm_no=body.firm_no or tenant.firm_no,
        period=body.period or tenant.period,
        date_from=body.date_from or body.BaslangicTarihi,
        date_to=body.date_to or body.BitisTarihi,
        force_refresh=body.force_refresh,
        params=body.params,
        tenant=tenant,
        catalog=catalog,
        mssql=mssql,
    )


async def _run_pool_query(
    *,
    query_id: str,
    firm_no: str,
    period: str,
    date_from: Optional[str],
    date_to: Optional[str],
    force_refresh: bool,
    params: Optional[dict[str, Any]],
    tenant: TenantContext,
    catalog: CatalogService,
    mssql: MssqlClient,
) -> CatalogRunResponse:
    # KRİTİK: Logo Object import/çağrı YOK — yalnızca havuz + MSSQL
    item = await catalog.get_query(query_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"Query not found in pool: {query_id}")

    sql = catalog.render(
        item,
        firm_no=firm_no,
        period=period,
        date_from=date_from,
        date_to=date_to,
        params=params,
    )
    if not sql:
        raise HTTPException(status_code=400, detail="Empty sql_template in pool entry")

    conn_kwargs = mssql_kwargs_from_tenant(tenant)
    if not mssql.configured and not (conn_kwargs.get("host") and conn_kwargs.get("database")):
        raise HTTPException(
            status_code=503,
            detail=(
                "MSSQL not configured for this firm. "
                "Register via POST /api/v1/connections (or PUT /api/v1/tenants/{code}/connection) "
                "with X-Tenant-Code / X-Firm-Code. "
                "Global MSSQL_* is only a single-tenant/dev fallback. Logo Object is not used."
            ),
        )

    cache_key = (
        f"pool:{tenant.firm_code}:{query_id}:{firm_no}:{period}:"
        f"{date_from}:{date_to}"
    )
    try:
        result = await mssql.execute(
            sql,
            firm_no=firm_no,
            period=period,
            force_refresh=force_refresh,
            cache_key=cache_key,
            **conn_kwargs,
        )
    except MssqlError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e

    # Best-effort SSE: query_ready (tenant kanalı; mirror yok)
    if result.get("source") != "cache":
        try:
            from app.realtime.hub import get_realtime_hub

            await get_realtime_hub().broadcast(
                tenant_code=tenant.firm_code,
                firm_no=firm_no,
                event="query_ready",
                payload={
                    "query_id": str(item.get("id") or query_id),
                    "row_count": int(result.get("row_count") or 0),
                    "source": result.get("source") or "mssql",
                    "cache_key": cache_key,
                },
            )
        except Exception:
            pass

    return CatalogRunResponse(
        status=result.get("status", "ok"),
        query_id=str(item.get("id") or query_id),
        code=str(item.get("code") or ""),
        name=str(item.get("name") or ""),
        data=result.get("data") or [],
        row_count=int(result.get("row_count") or 0),
        source=str(result.get("source") or "mssql"),
        firm_no=firm_no,
        period=period,
        sql_rendered=sql if force_refresh else None,
        runtime="mssql_only",
        logo_object_used=False,
    )


