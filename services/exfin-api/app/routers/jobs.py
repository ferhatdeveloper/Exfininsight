"""Async rapor job — RabbitMQ enqueue iskeleti (opsiyonel)."""

from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.middleware.auth import require_auth
from app.rabbitmq import get_rabbitmq_client

router = APIRouter(prefix="/api/v1/jobs", tags=["jobs"])


class ReportJobRequest(BaseModel):
    query_id: str = Field(..., min_length=1)
    tenant_code: Optional[str] = None
    firm_no: Optional[str] = None
    period: Optional[str] = None
    params: Optional[dict[str, Any]] = None


@router.get("/status")
async def jobs_status(_: dict = Depends(require_auth)):
    """RabbitMQ kuyruk durumu (canlı ping, 30s cache)."""
    client = get_rabbitmq_client()
    return {
        "jobs": True,
        "rabbitmq": client.status(live_check=True),
        "realtime_unchanged": "sse_cache",
        "hint": (
            "RABBITMQ_URL boşsa enqueue queued=false döner; "
            "SSE + Redis kararı bozulmaz."
        ),
    }


@router.post("/reports")
async def enqueue_report_job(
    body: ReportJobRequest,
    _: dict = Depends(require_auth),
):
    """
    Ağır rapor işini kuyruğa koy (publish iskeleti).
    Worker: `python scripts/rabbit_worker.py` (ayrı süreç).
    """
    client = get_rabbitmq_client()
    result = client.enqueue_report_job(
        query_id=body.query_id.strip(),
        tenant_code=body.tenant_code or "",
        firm_no=body.firm_no or "",
        period=body.period or "",
        params=body.params,
    )
    return result
