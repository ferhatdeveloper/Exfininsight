"""Cache invalidation helpers — TTL query_result_cache only; no SQLite mirror."""

from __future__ import annotations

import logging
from typing import Any, Optional

from app.clients.logo_rest import get_logo_client
from app.clients.mssql import get_mssql_client
from app.realtime.hub import get_realtime_hub

logger = logging.getLogger(__name__)


def _normalize_firm(firm_no: Optional[str]) -> Optional[str]:
    if firm_no is None or str(firm_no).strip() == "":
        return None
    s = str(firm_no).strip()
    return s.zfill(3) if s.isdigit() else s


def invalidate_query_caches(
    *,
    tenant_code: str,
    firm_no: Optional[str] = None,
    query_id: Optional[str] = None,
    cache_key: Optional[str] = None,
) -> dict[str, Any]:
    """
    Havuz anahtarları: pool:{TENANT}:{query_id}:{firm_no}:{period}:...
    Exact cache_key verilirse yalnızca o silinir.
    """
    code = (tenant_code or "").strip().upper()
    if not code:
        return {"cleared": 0, "error": "tenant_code required"}

    firm = _normalize_firm(firm_no)
    qid = (query_id or "").strip() or None
    mssql = get_mssql_client()
    logo = get_logo_client()
    details: list[str] = []

    if cache_key:
        cleared = 0
        if mssql.cache.delete(cache_key):
            cleared += 1
            details.append(f"mssql:{cache_key}")
        if logo.cache.delete(cache_key):
            cleared += 1
            details.append(f"logo_rest:{cache_key}")
        return {
            "cleared": cleared,
            "tenant_code": code,
            "firm_no": firm,
            "query_id": qid,
            "cache_key": cache_key,
            "details": details,
            "local_mirror": False,
        }

    # pool:TENANT:query_id:firm_no:...
    if qid and firm:
        prefix = f"pool:{code}:{qid}:{firm}:"

        def pred(key: str) -> bool:
            return key.startswith(prefix)

    elif qid:
        prefix = f"pool:{code}:{qid}:"

        def pred(key: str) -> bool:
            return key.startswith(prefix)

    elif firm:

        def pred(key: str) -> bool:
            if not key.startswith(f"pool:{code}:"):
                return False
            parts = key.split(":")
            # pool, TENANT, query_id, firm_no, ...
            return len(parts) >= 4 and parts[3] == firm

        prefix = f"pool:{code}:*:{firm}:"
    else:
        prefix = f"pool:{code}:"

        def pred(key: str) -> bool:
            return key.startswith(prefix)

    n1 = mssql.cache.invalidate_where(pred)
    n2 = logo.cache.invalidate_where(pred)
    cleared = n1 + n2
    details.append(f"match={prefix} mssql={n1} logo_rest={n2}")

    return {
        "cleared": cleared,
        "tenant_code": code,
        "firm_no": firm,
        "query_id": qid,
        "cache_key": None,
        "details": details,
        "local_mirror": False,
    }


async def invalidate_and_broadcast(
    *,
    tenant_code: str,
    firm_no: Optional[str] = None,
    query_id: Optional[str] = None,
    cache_key: Optional[str] = None,
    reason: Optional[str] = None,
) -> dict[str, Any]:
    result = invalidate_query_caches(
        tenant_code=tenant_code,
        firm_no=firm_no,
        query_id=query_id,
        cache_key=cache_key,
    )
    hub = get_realtime_hub()
    delivered = await hub.broadcast(
        tenant_code=tenant_code,
        firm_no=firm_no,
        event="cache_invalidated",
        payload={
            "cleared": result.get("cleared", 0),
            "query_id": query_id,
            "cache_key": cache_key,
            "reason": reason or "api",
            "details": result.get("details") or [],
        },
    )
    result["sse_delivered"] = delivered
    logger.info(
        "cache_invalidated tenant=%s firm=%s cleared=%s sse=%s",
        tenant_code,
        firm_no,
        result.get("cleared"),
        delivered,
    )
    return result
