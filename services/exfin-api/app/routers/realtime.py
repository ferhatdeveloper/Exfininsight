"""
SSE + cache invalidation (tenant/firm).

Realtime = EventSource stream + TTL cache invalidate.
Yerel ERP mirror / sürekli SQLite sync YOK.
"""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any, AsyncIterator, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant
from app.models.schemas import TenantContext
from app.realtime.hub import get_realtime_hub
from app.realtime.invalidation import invalidate_and_broadcast
from app.realtime.poller import get_realtime_poller

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/realtime", tags=["realtime"])


class InvalidateRequest(BaseModel):
    tenant_code: Optional[str] = Field(
        default=None,
        description="Yoksa X-Tenant-Code / tenant context kullanılır",
    )
    firm_no: Optional[str] = None
    query_id: Optional[str] = None
    cache_key: Optional[str] = None
    reason: Optional[str] = None


class AlertTickRequest(BaseModel):
    tenant_code: Optional[str] = None
    firm_no: Optional[str] = None
    alert_id: Optional[str] = None
    message: Optional[str] = None
    severity: str = "info"
    payload: Optional[dict[str, Any]] = None


def _sse_format(event: str, data: dict[str, Any], event_id: Optional[str] = None) -> str:
    lines = []
    if event_id:
        lines.append(f"id: {event_id}")
    lines.append(f"event: {event}")
    lines.append(f"data: {json.dumps(data, default=str)}")
    lines.append("")
    lines.append("")
    return "\n".join(lines)


@router.get("/events")
async def realtime_events(
    request: Request,
    tenant_param: Optional[str] = Query(default=None, alias="tenant"),
    firm_no: Optional[str] = Query(default=None),
    tenant: TenantContext = Depends(get_tenant),
    _: dict = Depends(require_auth),
    settings: Settings = Depends(get_settings),
):
    """
    SSE aboneliği — kanal: tenant (+ opsiyonel firm_no).

    EventSource header desteklemez; AUTH_REQUIRED iken
    `?access_token=` veya `?token=` query param kullanın.
    Scope: X-Tenant-Code / ?tenant= / tenant context.
    """
    code = (
        (tenant_param or "").strip().upper()
        or (tenant.firm_code or "").strip().upper()
        or "DEFAULT"
    )
    firm = firm_no or tenant.firm_no
    hub = get_realtime_hub()
    sid, queue = await hub.subscribe(code, firm)
    heartbeat = max(5, int(settings.realtime_heartbeat_sec))

    async def gen() -> AsyncIterator[str]:
        try:
            yield _sse_format(
                "heartbeat",
                {
                    "tenant_code": code,
                    "firm_no": firm,
                    "subscriber_id": sid,
                    "local_mirror": False,
                    "message": "subscribed",
                },
            )
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=heartbeat)
                except asyncio.TimeoutError:
                    yield _sse_format(
                        "heartbeat",
                        {"tenant_code": code, "firm_no": firm, "ts": True},
                    )
                    continue

                # Isolation: drop if wrong tenant (defense in depth)
                msg_tenant = str(msg.get("tenant_code") or "").upper()
                if msg_tenant and msg_tenant != code:
                    logger.warning(
                        "sse dropped cross-tenant event for channel=%s got=%s",
                        code,
                        msg_tenant,
                    )
                    continue

                ev = str(msg.get("event") or "message")
                yield _sse_format(ev, msg)
        finally:
            await hub.unsubscribe(code, firm, sid)

    return StreamingResponse(
        gen(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/invalidate")
async def realtime_invalidate(
    body: InvalidateRequest,
    tenant: TenantContext = Depends(get_tenant),
    _: dict = Depends(require_auth),
):
    """
    Eşleşen query_result_cache girdilerini siler ve tenant/firm kanalına
    `cache_invalidated` SSE yayınlar. Yerel mirror yok.
    """
    code = (
        (body.tenant_code or "").strip().upper()
        or (tenant.firm_code or "").strip().upper()
    )
    if not code:
        raise HTTPException(status_code=400, detail="tenant_code required")

    # Cross-tenant guard: body tenant, context'ten farklıysa ve auth bypass değilse
    # (AUTH_REQUIRED=false iken body serbest; aksi halde aynı tenant zorunlu)
    ctx = (tenant.firm_code or "").strip().upper()
    if ctx and ctx != "DEFAULT" and code != ctx:
        raise HTTPException(
            status_code=403,
            detail="Cannot invalidate another tenant's cache",
        )

    firm = body.firm_no or tenant.firm_no
    result = await invalidate_and_broadcast(
        tenant_code=code,
        firm_no=firm,
        query_id=body.query_id,
        cache_key=body.cache_key,
        reason=body.reason or "api",
    )
    return {"success": True, **result}


@router.post("/alert-tick")
async def realtime_alert_tick(
    body: AlertTickRequest,
    tenant: TenantContext = Depends(get_tenant),
    _: dict = Depends(require_auth),
):
    """Opsiyonel `alert_tick` olayı — aynı tenant kanalına."""
    code = (
        (body.tenant_code or "").strip().upper()
        or (tenant.firm_code or "").strip().upper()
        or "DEFAULT"
    )
    ctx = (tenant.firm_code or "").strip().upper()
    if ctx and ctx != "DEFAULT" and code != ctx:
        raise HTTPException(status_code=403, detail="Cross-tenant alert forbidden")

    firm = body.firm_no or tenant.firm_no
    hub = get_realtime_hub()
    delivered = await hub.broadcast(
        tenant_code=code,
        firm_no=firm,
        event="alert_tick",
        payload={
            "alert_id": body.alert_id,
            "message": body.message,
            "severity": body.severity,
            **(body.payload or {}),
        },
    )
    return {"success": True, "sse_delivered": delivered, "tenant_code": code, "firm_no": firm}


@router.get("/status")
async def realtime_status(_: dict = Depends(require_auth)):
    hub = get_realtime_hub()
    poller = get_realtime_poller()
    return {
        "success": True,
        "mode": "sse_cache",
        "local_mirror": False,
        "hub": hub.stats(),
        "poller": poller.stats(),
        "events": [
            "cache_invalidated",
            "query_ready",
            "heartbeat",
            "alert_tick",
        ],
        "subscribe": "GET /api/v1/realtime/events?tenant=CODE&firm_no=001",
        "invalidate": "POST /api/v1/realtime/invalidate",
        "auth_note": (
            "EventSource cannot set Authorization headers; "
            "pass ?access_token= or ?token= when AUTH_REQUIRED=true"
        ),
    }
