"""Realtime: SSE + cache invalidation (tenant/firm). No local ERP mirror."""

from app.realtime.hub import RealtimeHub, get_realtime_hub

__all__ = ["RealtimeHub", "get_realtime_hub"]
