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
from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant, mssql_kwargs_from_tenant
from app.models.schemas import (
    CatalogRunRequest,
    CatalogRunResponse,
    PoolSaveRequest,
    QueryAggregateRequest,
    TenantContext,
)
from app.sql_limits import build_aggregate_sql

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
async def pool_runtime_meta(
    settings: Settings = Depends(get_settings),
    _: dict = Depends(require_auth),
):
    redis_on = bool((settings.redis_url or "").strip())
    return {
        "pool": True,
        "runtime": "mssql_only",
        "logo_object_on_run": False,
        "nl_sql_flow": (
            "Object DLL doğrudan NL SQL üretmez. "
            "API AI (OpenAI/gateway) + şema/Object metadata → SQL → "
            "POST /queries/pool/save ile ortak havuza kaydet."
        ),
        "message": (
            "Havuz sorguları yalnızca MSSQL (+ Redis/TTL cache) ile çalışır. "
            "Logo Object her istekte çağrılmaz; Object yalnızca opsiyonel "
            "admin generate/refresh / şema metadata için (LOGO_OBJECT_ENABLED)."
        ),
        "local_mirror": False,
        "realtime": "sse_cache",
        "row_limits": {
            "silent_top_5000": False,
            "mssql_max_rows": "env MSSQL_MAX_ROWS (default 100000)",
            "paging": "offset + limit on /run; COUNT(*) OVER → total_count",
            "cache": "REDIS_URL → Redis TTL; yoksa bellek TTL",
            "redis_enabled": redis_on,
            "rabbitmq": (
                "optional — RABBITMQ_URL for async report jobs "
                "(POST /api/v1/jobs/reports); sync /run still works without it"
            ),
        },
        "endpoints": {
            "list": "GET /api/v1/queries",
            "get": "GET /api/v1/queries/{id}",
            "run_get": "GET /api/v1/queries/{id}/run?offset=&limit=",
            "run_post": "POST /api/v1/queries/{id}/run",
            "summary": "POST /api/v1/queries/{id}/summary — SQL COUNT/SUM tüm veri",
            "pool_save": "POST /api/v1/queries/pool/save — NL SQL → ortak havuz",
            "pool_sync_github": "POST /api/v1/queries/pool/sync-github — private GitHub pool_*.yaml",
            "pool_sync_status": "GET /api/v1/queries/pool/sync-status",
            "nl_to_sql": "POST /api/v1/ai/nl-to-sql",
            "raw_sql": "POST /api/v1/database/execute",
            "sse": "GET /api/v1/realtime/events",
            "invalidate": "POST /api/v1/realtime/invalidate",
            "async_report_job": "POST /api/v1/jobs/reports",
        },
    }


@router.get("/queries/pool/sync-status")
async def pool_sync_status(
    settings: Settings = Depends(get_settings),
    _: dict = Depends(require_auth),
):
    """GitHub senkron durumu — token asla donmez."""
    from app.clients.github_queries_sync import github_sync_status

    return github_sync_status(settings)


@router.post("/queries/pool/sync-github")
async def pool_sync_github(
    force: bool = Query(False, description="Ayni icerik olsa da yeniden yaz"),
    settings: Settings = Depends(get_settings),
    _: dict = Depends(require_auth),
):
    """
    Ozel GitHub reposundan pool_*.yaml ceker (Contents API + PAT).
    Token: QUERIES_GITHUB_TOKEN (.env) — yanitta/logda gosterilmez.
    """
    from app.clients.github_queries_sync import sync_queries_from_github

    result = await sync_queries_from_github(settings, force=force)
    if not result.get("ok") and not result.get("files_written"):
        raise HTTPException(
            status_code=400,
            detail=result.get("error") or "GitHub senkron basarisiz",
        )
    return result


@router.post("/queries/pool/save")
async def save_query_to_pool(
    body: PoolSaveRequest,
    catalog: CatalogService = Depends(get_catalog),
    _: dict = Depends(require_auth),
):
    """NL→SQL veya elle SQL’i ortak havuza (pool_nl_saved.yaml) kaydeder."""
    sql = (body.sql_template or "").strip()
    if not sql:
        raise HTTPException(status_code=400, detail="sql_template required")
    # Readonly guard — yazma ifadeleri havuza alınmaz
    upper = sql.upper()
    for bad in ("INSERT ", "UPDATE ", "DELETE ", "DROP ", "ALTER ", "TRUNCATE ", "EXEC "):
        if bad in upper:
            raise HTTPException(status_code=400, detail=f"readonly SQL only ({bad.strip()})")
    code = (body.code or body.id or "").strip()
    if not code:
        import hashlib
        import re

        slug = re.sub(r"[^a-zA-Z0-9]+", "-", (body.name or "nl").lower()).strip("-")[:40]
        code = f"nl-{slug}-{hashlib.sha1(sql.encode()).hexdigest()[:8]}"
    qid = (body.id or code).strip()
    result = catalog.save_to_pool_file(
        query_id=qid,
        code=code,
        name=body.name or code,
        sql_template=sql,
        category=body.category or "nl_saved",
        description_tr=body.description_tr or body.name or "",
        parameters=body.parameters,
        subcategory=body.subcategory,
    )
    return {"success": True, **result}


@router.post("/queries/{query_id}/summary")
@router.post("/logo/queries/{query_id}/summary")
async def query_summary(
    query_id: str,
    body: QueryAggregateRequest,
    tenant: TenantContext = Depends(get_tenant),
    catalog: CatalogService = Depends(get_catalog),
    mssql: MssqlClient = Depends(get_mssql_client),
    _: dict = Depends(require_auth),
):
    """
    Grid’den bağımsız SQL özet: COUNT(*) + SUM(kolonlar) — tüm veri (TOP yok).
    KPI / toplamlar için; satır listesi /run ile ayrı çekilir.
    """
    item = await catalog.get_query(query_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"Query not found in pool: {query_id}")

    firm_no = body.firm_no or tenant.firm_no
    period = body.period or tenant.period
    date_from = body.date_from or body.BaslangicTarihi
    date_to = body.date_to or body.BitisTarihi
    sql = catalog.render(
        item,
        firm_no=firm_no,
        period=period,
        date_from=date_from,
        date_to=date_to,
        params=body.params,
    )
    if not sql:
        raise HTTPException(status_code=400, detail="Empty sql_template")

    agg_sql = build_aggregate_sql(sql, body.sum_columns)
    conn_kwargs = mssql_kwargs_from_tenant(tenant)
    cache_key = (
        f"pool-sum:{tenant.firm_code}:{query_id}:{firm_no}:{period}:"
        f"{date_from}:{date_to}:{','.join(body.sum_columns or [])}"
    )
    try:
        result = await mssql.execute(
            agg_sql,
            firm_no=firm_no,
            period=period,
            force_refresh=body.force_refresh,
            cache_key=cache_key,
            lift_sql_top=False,
            max_rows=10,
            **conn_kwargs,
        )
    except MssqlError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e

    rows = result.get("data") or []
    summary = rows[0] if rows and isinstance(rows[0], dict) else {}
    return {
        "success": True,
        "query_id": query_id,
        "summary": summary,
        "row_total": summary.get("row_total"),
        "source": result.get("source") or "mssql",
        "cache": result.get("source") == "cache",
        "sql_rendered": agg_sql if body.force_refresh else None,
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
    offset: int = Query(default=0, ge=0),
    limit: Optional[int] = Query(default=None, ge=1, le=50000),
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
        offset=offset,
        limit=limit,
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
        offset=body.offset or 0,
        limit=body.limit,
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
    offset: int = 0,
    limit: Optional[int] = None,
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
        f"{date_from}:{date_to}:o{offset}:l{limit}"
    )
    try:
        result = await mssql.execute(
            sql,
            firm_no=firm_no,
            period=period,
            force_refresh=force_refresh,
            cache_key=cache_key,
            offset=offset,
            limit=limit,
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
                    "total_count": result.get("total_count"),
                    "truncated": bool(result.get("truncated")),
                    "source": result.get("source") or "mssql",
                    "cache_key": cache_key,
                },
            )
        except Exception:
            pass

    total = result.get("total_count")
    return CatalogRunResponse(
        status=result.get("status", "ok"),
        query_id=str(item.get("id") or query_id),
        code=str(item.get("code") or ""),
        name=str(item.get("name") or ""),
        data=result.get("data") or [],
        row_count=int(result.get("row_count") or 0),
        total_count=int(total) if total is not None else None,
        truncated=bool(result.get("truncated")),
        has_more=bool(result.get("has_more")),
        complete=bool(result.get("complete", True)),
        offset=int(result.get("offset") or offset or 0),
        limit=result.get("limit") if result.get("limit") is not None else limit,
        source=str(result.get("source") or "mssql"),
        firm_no=firm_no,
        period=period,
        sql_rendered=sql if force_refresh else None,
        runtime="mssql_only",
        logo_object_used=False,
    )


