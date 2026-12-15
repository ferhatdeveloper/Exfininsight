"""Health endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app import __version__
from app.clients.logo_object_adapter import get_logo_object_adapter
from app.clients.logo_rest import get_logo_client
from app.clients.mssql import get_mssql_client
from app.config import Settings, get_settings
from app.rabbitmq import get_rabbitmq_client

router = APIRouter(tags=["health"])


@router.get("/health")
@router.get("/api/v1/health")
async def health(settings: Settings = Depends(get_settings)):
    mssql = get_mssql_client()
    logo = get_logo_client()
    od = get_logo_object_adapter()
    rabbit = get_rabbitmq_client()
    return {
        "status": "ok",
        "service": "exfin-api",
        "version": __version__,
        "mssql_configured": mssql.configured,
        "logo_rest_configured": logo.configured,
        "logo_object_enabled": settings.logo_object_enabled,
        "logo_object": od.status(),
        "primary_path": "mssql",
        "max_concurrent_logo_calls": settings.max_concurrent_logo_calls,
        "query_cache_ttl_sec": settings.query_cache_ttl_sec,
        "auth_required": settings.auth_required,
        "redis_configured": bool((settings.redis_url or "").strip()),
        "realtime_mode": "sse_cache",
        "rabbitmq": rabbit.status(live_check=True),
    }
