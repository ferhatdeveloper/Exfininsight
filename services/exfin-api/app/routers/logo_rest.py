"""Logo REST proxy — all Logo HTTP flows under /api/v1/logo/rest."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.clients.logo_rest import LogoRestClient, LogoRestError, get_logo_client
from app.clients.rest_catalog import load_logo_rest_catalog, rest_schema_for_ai
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant
from app.models.schemas import ProxyRequest, TenantContext

router = APIRouter(prefix="/api/v1/logo/rest", tags=["logo-rest"])


def _http_err(e: LogoRestError) -> HTTPException:
    return HTTPException(status_code=e.status_code, detail=str(e))


@router.get("/status")
async def rest_status(
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    return {
        "configured": logo.configured,
        "base_url": logo.base_url or None,
        "limiter": logo.limiter.stats(),
        "cache": logo.cache.stats(),
        "schema": "GET /api/v1/logo/rest/schema",
        "schema_catalog": "config/logo-rest/logo_rest_catalog.json",
        "for_nl_to_sql": False,
        "primary_read": "mssql",
    }


@router.get("/schema")
async def rest_schema(
    compact: bool = True,
    _: dict = Depends(require_auth),
):
    """
    Logo REST / Tiger REST catalog (metadata).
    LOGO_REST_BASE_URL gerekmez — dosya katalogudur; upstream çağrı yok.
    NL→SQL birincil kaynak değildir.
    """
    if compact:
        return {
            "source": "logo_rest_catalog",
            "for_nl_to_sql": False,
            "catalog": rest_schema_for_ai(compact=True),
        }
    return {
        "source": "logo_rest_catalog",
        "for_nl_to_sql": False,
        "catalog": load_logo_rest_catalog(),
    }


@router.get("/queries")
async def list_queries(
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    try:
        data = await logo.list_queries()
        return {"source": "logo_rest", "data": data}
    except LogoRestError as e:
        raise _http_err(e) from e


@router.post("/execute")
async def execute(
    body: dict[str, Any],
    tenant: TenantContext = Depends(get_tenant),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    sql = (body.get("sql") or body.get("query") or "").strip()
    if not sql:
        raise HTTPException(status_code=400, detail="sql required")
    try:
        return await logo.execute_sql(
            sql,
            firm_no=body.get("firm_no") or tenant.firm_no,
            period=body.get("period") or tenant.period,
            force_refresh=bool(body.get("force_refresh")),
            cache_key=body.get("cache_key"),
        )
    except LogoRestError as e:
        raise _http_err(e) from e


@router.get("/metadata/tables")
async def metadata_tables(
    schema: Optional[str] = Query(default=None),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    try:
        return await logo.metadata_tables(schema=schema)
    except LogoRestError as e:
        raise _http_err(e) from e


@router.get("/metadata/columns")
async def metadata_columns(
    table: Optional[str] = Query(default=None),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    try:
        return await logo.metadata_columns(table=table)
    except LogoRestError as e:
        raise _http_err(e) from e


@router.get("/companies")
async def companies(
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    try:
        return await logo.list_companies()
    except LogoRestError as e:
        raise _http_err(e) from e


@router.get("/periods")
async def periods(
    firm_no: Optional[str] = Query(default=None),
    tenant: TenantContext = Depends(get_tenant),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    try:
        return await logo.list_periods(firm_no=firm_no or tenant.firm_no)
    except LogoRestError as e:
        raise _http_err(e) from e


@router.post("/proxy")
async def proxy(
    body: ProxyRequest,
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    """Generic passthrough for any Logo REST path not yet wrapped."""
    path = body.path or ""
    if not path.startswith("/"):
        path = "/" + path
    if path.startswith("http://") or path.startswith("https://"):
        raise HTTPException(
            status_code=400,
            detail="path must be relative to LOGO_REST_BASE_URL (start with /)",
        )
    method = (body.method or "GET").upper()
    if method not in {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}:
        raise HTTPException(status_code=400, detail=f"Unsupported method: {method}")
    try:
        data = await logo.request(
            method,
            path,
            json_body=body.body if method not in {"GET", "HEAD"} else None,
            params=body.query,
            headers=body.headers,
        )
        return {"success": True, "path": path, "method": method, "data": data}
    except LogoRestError as e:
        raise _http_err(e) from e


@router.api_route(
    "/passthrough/{full_path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
)
async def passthrough(
    full_path: str,
    request: Request,
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    """
    Catch-all proxy: /api/v1/logo/rest/passthrough/<logo-relative-path>
    Forwards method, query string, and JSON body to Logo REST.
    """
    path = "/" + full_path.lstrip("/")
    body = None
    if request.method.upper() not in {"GET", "HEAD", "OPTIONS"}:
        try:
            body = await request.json()
        except Exception:
            body = None
    try:
        data = await logo.request(
            request.method,
            path,
            json_body=body,
            params=dict(request.query_params),
        )
        return data
    except LogoRestError as e:
        raise _http_err(e) from e


@router.post("/cache/clear")
async def clear_cache(
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    n = logo.clear_cache()
    return {"success": True, "cleared": n, "message": "LOGO response cache cleared"}


# Backward-compatible aliases under /api/v1/logo (used by older callers)
alias_router = APIRouter(prefix="/api/v1/logo", tags=["logo-aliases"])


@alias_router.get("/queries")
async def alias_queries(logo: LogoRestClient = Depends(get_logo_client), _: dict = Depends(require_auth)):
    return await list_queries(logo=logo, _=_)


@alias_router.post("/execute")
async def alias_execute(
    body: dict[str, Any],
    tenant: TenantContext = Depends(get_tenant),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    return await execute(body=body, tenant=tenant, logo=logo, _=_)
