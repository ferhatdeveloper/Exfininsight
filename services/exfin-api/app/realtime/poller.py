"""
Opsiyonel hafif fingerprint poller — varsayılan KAPALI.

Seçili havuz query id'lerini tenant için periyodik çalıştırır;
satır hash değişirse `cache_invalidated` + `query_ready` yayınlar.
LOGO'yu ezmemek için: REALTIME_POLLER_MAX_CONCURRENT (varsayılan 1),
interval + query listesi rate-limit.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from typing import Any, Optional

from app.clients.catalog import get_catalog
from app.clients.connections import get_connection_store
from app.clients.mssql import MssqlError, get_mssql_client
from app.config import Settings, get_settings
from app.middleware.tenant import mssql_kwargs_from_tenant
from app.models.schemas import TenantContext
from app.realtime.hub import get_realtime_hub
from app.realtime.invalidation import invalidate_and_broadcast

logger = logging.getLogger(__name__)


def _fingerprint(rows: list[Any]) -> str:
    raw = json.dumps(rows, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


class RealtimePoller:
    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self._task: Optional[asyncio.Task] = None
        self._stop = asyncio.Event()
        self._fingerprints: dict[str, str] = {}
        self._sem = asyncio.Semaphore(
            max(1, int(self.settings.realtime_poller_max_concurrent))
        )

    @property
    def enabled(self) -> bool:
        return bool(self.settings.realtime_poller_enabled)

    def stats(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled,
            "running": self._task is not None and not self._task.done(),
            "interval_sec": self.settings.realtime_poller_interval_sec,
            "max_concurrent": self.settings.realtime_poller_max_concurrent,
            "query_ids": self.settings.realtime_poller_query_id_list,
            "tenant_codes": self.settings.realtime_poller_tenant_list,
            "tracked_fingerprints": len(self._fingerprints),
            "local_mirror": False,
            "note": (
                "Poller MSSQL read-only; no SQLite/ERP row mirror. "
                "Keep max_concurrent low to avoid hammering LOGO DB."
            ),
        }

    async def start(self) -> None:
        if not self.enabled:
            logger.info("realtime poller disabled (default)")
            return
        if self._task and not self._task.done():
            return
        self._stop.clear()
        self._task = asyncio.create_task(self._loop(), name="realtime-poller")
        logger.info(
            "realtime poller started interval=%ss max_concurrent=%s queries=%s",
            self.settings.realtime_poller_interval_sec,
            self.settings.realtime_poller_max_concurrent,
            self.settings.realtime_poller_query_id_list,
        )

    async def stop(self) -> None:
        self._stop.set()
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        logger.info("realtime poller stopped")

    async def _loop(self) -> None:
        interval = max(15, int(self.settings.realtime_poller_interval_sec))
        while not self._stop.is_set():
            try:
                await self._tick()
            except Exception:
                logger.exception("realtime poller tick failed")
            try:
                await asyncio.wait_for(self._stop.wait(), timeout=interval)
            except asyncio.TimeoutError:
                continue

    async def _tick(self) -> None:
        query_ids = self.settings.realtime_poller_query_id_list
        if not query_ids:
            return
        tenants = await self._resolve_tenants()
        if not tenants:
            return

        tasks = []
        for tenant in tenants:
            for qid in query_ids:
                tasks.append(self._check_one(tenant, qid))
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)

    async def _resolve_tenants(self) -> list[TenantContext]:
        settings = self.settings
        store = get_connection_store()
        codes = settings.realtime_poller_tenant_list
        out: list[TenantContext] = []

        if codes:
            for code in codes:
                conn = await store.get_by_tenant_code(code)
                if not conn:
                    mapped = settings.resolve_tenant(code)
                    out.append(
                        TenantContext(
                            firm_code=code,
                            firm_no=mapped.get("firm_no") or settings.default_firm_no,
                            period=mapped.get("period") or settings.default_period,
                            mssql_database=mapped.get("mssql_database") or None,
                            mssql_host=mapped.get("mssql_host") or None,
                        )
                    )
                    continue
                out.append(
                    TenantContext(
                        firm_code=conn.tenant_code,
                        firm_no=conn.firm_no or settings.default_firm_no,
                        period=conn.period or settings.default_period,
                        connection_id=conn.id,
                        connection_source=conn.source,
                        mssql_host=conn.mssql_host or None,
                        mssql_port=conn.mssql_port,
                        mssql_database=conn.mssql_database or None,
                        mssql_user=conn.mssql_user or None,
                        mssql_password=conn.mssql_password or None,
                        mssql_driver=conn.mssql_driver or None,
                        mssql_encrypt=conn.mssql_encrypt,
                        mssql_trust_server_certificate=conn.mssql_trust_server_certificate,
                    )
                )
            return out

        # Explicit tenant list yoksa poller no-op (yanlışlıkla tüm tenant'lara vurmasın)
        return []

    async def _check_one(self, tenant: TenantContext, query_id: str) -> None:
        async with self._sem:
            catalog = get_catalog()
            mssql = get_mssql_client()
            item = await catalog.get_query(query_id)
            if not item:
                return
            sql = catalog.render(
                item,
                firm_no=tenant.firm_no,
                period=tenant.period,
            )
            if not sql:
                return
            conn_kwargs = mssql_kwargs_from_tenant(tenant)
            try:
                result = await mssql.execute(
                    sql,
                    firm_no=tenant.firm_no,
                    period=tenant.period,
                    force_refresh=True,
                    cache_key=(
                        f"pool:{tenant.firm_code}:{query_id}:"
                        f"{tenant.firm_no}:{tenant.period}:None:None"
                    ),
                    **conn_kwargs,
                )
            except MssqlError as e:
                logger.warning(
                    "poller skip tenant=%s query=%s: %s",
                    tenant.firm_code,
                    query_id,
                    e,
                )
                return

            rows = result.get("data") or []
            fp = _fingerprint(rows)
            fp_key = f"{tenant.firm_code}:{tenant.firm_no}:{query_id}"
            prev = self._fingerprints.get(fp_key)
            self._fingerprints[fp_key] = fp
            if prev is None or prev == fp:
                return

            await invalidate_and_broadcast(
                tenant_code=tenant.firm_code,
                firm_no=tenant.firm_no,
                query_id=query_id,
                reason="poller_fingerprint",
            )
            hub = get_realtime_hub()
            await hub.broadcast(
                tenant_code=tenant.firm_code,
                firm_no=tenant.firm_no,
                event="query_ready",
                payload={
                    "query_id": query_id,
                    "row_count": len(rows),
                    "fingerprint": fp[:16],
                    "reason": "poller_fingerprint",
                },
            )


_poller: Optional[RealtimePoller] = None


def get_realtime_poller() -> RealtimePoller:
    global _poller
    if _poller is None:
        _poller = RealtimePoller()
    return _poller
