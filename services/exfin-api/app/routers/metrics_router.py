"""Prometheus-friendly metrics."""

from __future__ import annotations

from fastapi import APIRouter, Response

from app.clients.mssql import get_mssql_client
from app.config import get_settings
from app.metrics import render_prometheus

router = APIRouter(tags=["metrics"])


@router.get("/metrics")
async def metrics():
    settings = get_settings()
    mssql = get_mssql_client()
    body = render_prometheus(
        limiter=mssql.limiter,
        cache=mssql.cache,
        logo_object_enabled=settings.logo_object_enabled,
        mssql_configured=mssql.configured,
    )
    return Response(content=body, media_type="text/plain; version=0.0.4; charset=utf-8")
