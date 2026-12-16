"""Prometheus metrik metni."""

from __future__ import annotations

from typing import Any, Optional

from app.cache import TtlCache
from app.rate_limit import ConcurrentLimiter


def render_prometheus(
    *,
    limiter: Optional[ConcurrentLimiter] = None,
    cache: Optional[TtlCache] = None,
    logo_object_enabled: bool = False,
    logo_object_write_enabled: bool = False,
    logo_object_read_via_object: bool = False,
    mssql_configured: bool = False,
    extra: Optional[dict[str, Any]] = None,
) -> str:
    lines = [
        "# HELP exfin_api_up Service up",
        "# TYPE exfin_api_up gauge",
        "exfin_api_up 1",
        f"exfin_logo_object_enabled {1 if logo_object_enabled else 0}",
        f"exfin_logo_object_write_enabled {1 if logo_object_write_enabled else 0}",
        f"exfin_logo_object_read_via_object {1 if logo_object_read_via_object else 0}",
        f"exfin_mssql_configured {1 if mssql_configured else 0}",
    ]
    if limiter:
        s = limiter.stats()
        lines.extend(
            [
                "# HELP exfin_logo_in_flight Concurrent LOGO/MSSQL slots in use",
                "# TYPE exfin_logo_in_flight gauge",
                f"exfin_logo_in_flight {s['in_flight']}",
                "# HELP exfin_logo_calls_total Total gated calls",
                "# TYPE exfin_logo_calls_total counter",
                f"exfin_logo_calls_total {s['total']}",
                "# HELP exfin_logo_errors_total Gated call errors",
                "# TYPE exfin_logo_errors_total counter",
                f"exfin_logo_errors_total {s['errors']}",
            ]
        )
    if cache:
        c = cache.stats()
        lines.extend(
            [
                "# HELP exfin_cache_hits_total Cache hits",
                "# TYPE exfin_cache_hits_total counter",
                f"exfin_cache_hits_total {c['hits']}",
                "# HELP exfin_cache_misses_total Cache misses",
                "# TYPE exfin_cache_misses_total counter",
                f"exfin_cache_misses_total {c['misses']}",
            ]
        )
    if extra:
        for k, v in extra.items():
            lines.append(f"{k} {v}")
    return "\n".join(lines) + "\n"
