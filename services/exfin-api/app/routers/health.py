"""Health endpoints."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends

from app import __version__
from app.clients.logo_rest import get_logo_client
from app.clients.mssql import get_mssql_client
from app.config import Settings, get_settings
from app.rabbitmq import get_rabbitmq_client

logger = logging.getLogger(__name__)
router = APIRouter(tags=["health"])


@router.get("/health")
@router.get("/api/v1/health")
async def health(settings: Settings = Depends(get_settings)):
    mssql = get_mssql_client()
    logo = get_logo_client()
    rabbit = get_rabbitmq_client()

    # Object adapter opsiyonel — import hatasi API'yi dusurmesin
    object_status: dict = {"enabled": False, "available": False}
    try:
        from app.clients.logo_object_adapter import get_logo_object_adapter

        object_status = get_logo_object_adapter().status()
    except Exception as e:
        logger.warning("logo_object status skip: %s", e)
        object_status = {
            "enabled": bool(getattr(settings, "logo_object_enabled", False)),
            "available": False,
            "error": str(e),
        }

    return {
        "status": "ok",
        "service": "exfin-api",
        "version": __version__,
        "mssql_configured": mssql.configured,
        "logo_rest_configured": logo.configured,
        "logo_object_enabled": settings.logo_object_enabled,
        "logo_object_write_enabled": bool(
            settings.logo_object_enabled and settings.logo_object_write_enabled
        ),
        "logo_object_read_via_object": bool(
            settings.logo_object_enabled
            and getattr(settings, "logo_object_read_via_object", False)
        ),
        "logo_object": object_status,
        "mssql_dml": False,
        "primary_path": "mssql",
        "primary_read": "mssql",
        "max_concurrent_logo_calls": settings.max_concurrent_logo_calls,
        "query_cache_ttl_sec": settings.query_cache_ttl_sec,
        "auth_required": settings.auth_required,
        "redis_configured": bool((settings.redis_url or "").strip()),
        "realtime_mode": "sse_cache",
        "rabbitmq": rabbit.status(live_check=True),
    }
