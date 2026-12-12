"""Tenant/firm scoped SSE hub — asla cross-tenant broadcast yok."""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, Optional
from uuid import uuid4

logger = logging.getLogger(__name__)


def channel_key(tenant_code: str, firm_no: Optional[str] = None) -> str:
    """Kanal: TENANT veya TENANT:firm_no (küçük harf firm normalize)."""
    code = (tenant_code or "DEFAULT").strip().upper() or "DEFAULT"
    if firm_no is None or str(firm_no).strip() == "":
        return code
    firm = str(firm_no).strip()
    if firm.isdigit():
        firm = firm.zfill(3)
    return f"{code}:{firm}"


class RealtimeHub:
    """
    Bellek içi abone kuyrukları.
    - subscribe(tenant, firm_no) → yalnızca o kanal + tenant-wide (firm yok) dinleyiciler
    - broadcast yalnızca aynı tenant_code altındaki abonelere gider
    """

    def __init__(self, *, queue_maxsize: int = 64) -> None:
        self._queue_maxsize = max(8, int(queue_maxsize))
        self._lock = asyncio.Lock()
        # channel -> {subscriber_id: asyncio.Queue}
        self._subs: dict[str, dict[str, asyncio.Queue]] = {}

    async def subscribe(
        self,
        tenant_code: str,
        firm_no: Optional[str] = None,
    ) -> tuple[str, asyncio.Queue]:
        key = channel_key(tenant_code, firm_no)
        sid = uuid4().hex
        q: asyncio.Queue = asyncio.Queue(maxsize=self._queue_maxsize)
        async with self._lock:
            self._subs.setdefault(key, {})[sid] = q
        logger.debug("sse subscribe channel=%s sid=%s", key, sid)
        return sid, q

    async def unsubscribe(
        self,
        tenant_code: str,
        firm_no: Optional[str],
        subscriber_id: str,
    ) -> None:
        key = channel_key(tenant_code, firm_no)
        async with self._lock:
            bucket = self._subs.get(key)
            if not bucket:
                return
            bucket.pop(subscriber_id, None)
            if not bucket:
                self._subs.pop(key, None)
        logger.debug("sse unsubscribe channel=%s sid=%s", key, subscriber_id)

    def _target_channels(
        self,
        tenant_code: str,
        firm_no: Optional[str],
    ) -> list[str]:
        """
        Aynı tenant içinde hedef kanallar.
        firm_no verilmişse: TENANT:firm + TENANT (tenant-wide aboneler).
        firm_no yoksa: TENANT ile başlayan tüm kanallar (tenant içi firmalar).
        """
        code = (tenant_code or "DEFAULT").strip().upper() or "DEFAULT"
        if firm_no is not None and str(firm_no).strip() != "":
            specific = channel_key(code, firm_no)
            return [specific, code]
        # Tenant-wide: code + code:*
        out = [code]
        for ch in self._subs:
            if ch.startswith(f"{code}:"):
                out.append(ch)
        return out

    async def broadcast(
        self,
        *,
        tenant_code: str,
        event: str,
        firm_no: Optional[str] = None,
        payload: Optional[dict[str, Any]] = None,
    ) -> int:
        """Yalnızca verilen tenant_code kanal(lar)ına iletir. Cross-tenant yok."""
        code = (tenant_code or "").strip().upper()
        if not code:
            logger.warning("sse broadcast rejected: empty tenant_code")
            return 0

        message = {
            "event": event,
            "tenant_code": code,
            "firm_no": (
                str(firm_no).zfill(3)
                if firm_no is not None and str(firm_no).isdigit()
                else (str(firm_no) if firm_no is not None else None)
            ),
            "ts": time.time(),
            "payload": payload or {},
        }

        targets = self._target_channels(code, firm_no)
        delivered = 0
        async with self._lock:
            for ch in targets:
                # Güvenlik: kanal tenant ile başlamalı
                if ch != code and not ch.startswith(f"{code}:"):
                    continue
                bucket = self._subs.get(ch) or {}
                for q in list(bucket.values()):
                    try:
                        q.put_nowait(message)
                        delivered += 1
                    except asyncio.QueueFull:
                        try:
                            _ = q.get_nowait()
                        except asyncio.QueueEmpty:
                            pass
                        try:
                            q.put_nowait(message)
                            delivered += 1
                        except asyncio.QueueFull:
                            logger.warning(
                                "sse drop event=%s channel=%s (queue full)",
                                event,
                                ch,
                            )
        return delivered

    def stats(self) -> dict[str, Any]:
        channels = {
            ch: len(bucket) for ch, bucket in self._subs.items()
        }
        return {
            "channels": channels,
            "subscribers": sum(channels.values()),
            "local_mirror": False,
        }


_hub: Optional[RealtimeHub] = None


def get_realtime_hub() -> RealtimeHub:
    global _hub
    if _hub is None:
        _hub = RealtimeHub()
    return _hub
