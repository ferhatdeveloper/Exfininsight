"""HTTP client for Logo REST with cache + concurrency limit."""

from __future__ import annotations

import logging
from typing import Any, Optional

import httpx

from app.cache import build_query_cache
from app.config import Settings, get_settings
from app.rate_limit import ConcurrentLimiter

logger = logging.getLogger(__name__)


class LogoRestError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


class LogoRestClient:
    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self.limiter = ConcurrentLimiter(self.settings.max_concurrent_logo_calls)
        self.cache = build_query_cache(
            self.settings.query_cache_ttl_sec,
            getattr(self.settings, "redis_url", "") or "",
        )
        self._http: Optional[httpx.AsyncClient] = None

    @property
    def configured(self) -> bool:
        return self.settings.logo_rest_configured

    @property
    def base_url(self) -> str:
        return (self.settings.logo_rest_base_url or "").rstrip("/")

    async def start(self) -> None:
        if self._http is None:
            self._http = httpx.AsyncClient(
                timeout=httpx.Timeout(self.settings.logo_rest_timeout_sec),
                follow_redirects=True,
            )

    async def stop(self) -> None:
        if self._http is not None:
            await self._http.aclose()
            self._http = None

    def clear_cache(self) -> int:
        return self.cache.clear()

    def _auth_headers(self, extra: Optional[dict[str, str]] = None) -> dict[str, str]:
        headers: dict[str, str] = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.settings.logo_rest_api_key:
            headers["X-API-Key"] = self.settings.logo_rest_api_key
            headers["Authorization"] = f"Bearer {self.settings.logo_rest_api_key}"
        elif self.settings.logo_rest_username:
            # Basic auth via httpx auth preferred; also send common LOGO headers
            headers["X-Logo-Username"] = self.settings.logo_rest_username
        if extra:
            headers.update({k: v for k, v in extra.items() if v is not None})
        return headers

    def _auth(self) -> Optional[httpx.BasicAuth]:
        if self.settings.logo_rest_username and not self.settings.logo_rest_api_key:
            return httpx.BasicAuth(
                self.settings.logo_rest_username,
                self.settings.logo_rest_password or "",
            )
        return None

    async def request(
        self,
        method: str,
        path: str,
        *,
        json_body: Any = None,
        params: Optional[dict[str, Any]] = None,
        headers: Optional[dict[str, str]] = None,
        use_cache: bool = False,
        cache_key: Optional[str] = None,
        force_refresh: bool = False,
    ) -> Any:
        if not self.configured:
            raise LogoRestError(
                "LOGO_REST_BASE_URL not configured",
                status_code=503,
            )
        if self._http is None:
            await self.start()

        path = path if path.startswith("/") else f"/{path}"
        url = f"{self.base_url}{path}"

        key = cache_key
        if use_cache and not force_refresh:
            key = key or self.cache.make_key(method, path, params, json_body)
            cached = self.cache.get(key)
            if cached is not None:
                logger.debug("cache hit %s %s", method, path)
                return cached

        async with self.limiter.slot():
            assert self._http is not None
            try:
                resp = await self._http.request(
                    method.upper(),
                    url,
                    json=json_body,
                    params=params,
                    headers=self._auth_headers(headers),
                    auth=self._auth(),
                )
            except httpx.HTTPError as e:
                raise LogoRestError(f"LOGO REST connection error: {e}", status_code=502) from e

        if resp.status_code >= 400:
            detail = resp.text[:500]
            try:
                data = resp.json()
                detail = str(
                    data.get("detail")
                    or data.get("message")
                    or data.get("error")
                    or detail
                )
            except Exception:
                pass
            raise LogoRestError(detail, status_code=resp.status_code)

        if not resp.content:
            result: Any = {}
        else:
            try:
                result = resp.json()
            except Exception:
                result = {"raw": resp.text}

        if use_cache:
            key = key or self.cache.make_key(method, path, params, json_body)
            self.cache.set(key, result)

        return result

    async def execute_sql(
        self,
        sql: str,
        *,
        firm_no: Optional[str] = None,
        period: Optional[str] = None,
        force_refresh: bool = False,
        cache_key: Optional[str] = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {"sql": sql}
        if firm_no:
            body["firm_no"] = firm_no
        if period:
            body["period"] = period

        key = cache_key or self.cache.make_key("execute", sql, firm_no, period)
        if not force_refresh:
            cached = self.cache.get(key)
            if cached is not None:
                if isinstance(cached, dict):
                    out = dict(cached)
                    out["source"] = "cache"
                    return out
                return {"status": "ok", "data": cached, "row_count": len(cached) if isinstance(cached, list) else 0, "source": "cache"}

        # Try common LOGO REST execute paths
        last_err: Optional[LogoRestError] = None
        for path in ("/execute", "/api/execute", "/v1/execute", "/query/execute"):
            try:
                raw = await self.request(
                    "POST",
                    path,
                    json_body=body,
                    force_refresh=True,
                )
                rows = raw
                if isinstance(raw, dict):
                    rows = raw.get("data") or raw.get("rows") or raw.get("result") or raw.get("Items") or []
                    if not isinstance(rows, list) and "data" not in (raw or {}):
                        # Entire object is the payload — keep as single structure
                        if isinstance(raw.get("Items"), list):
                            rows = raw["Items"]
                        elif isinstance(raw, dict) and not any(
                            k in raw for k in ("data", "rows", "result")
                        ):
                            rows = [raw] if raw else []
                if not isinstance(rows, list):
                    rows = []
                result = {
                    "status": "ok",
                    "data": rows,
                    "row_count": len(rows),
                    "source": "logo_rest",
                }
                self.cache.set(key, result)
                return result
            except LogoRestError as e:
                last_err = e
                if e.status_code not in (404, 405):
                    raise
                continue

        if last_err:
            raise last_err
        raise LogoRestError("No LOGO execute endpoint available", status_code=502)

    async def list_queries(self) -> Any:
        for path in ("/queries", "/api/queries", "/v1/queries"):
            try:
                return await self.request("GET", path, use_cache=True)
            except LogoRestError as e:
                if e.status_code not in (404, 405):
                    raise
        return []

    async def metadata_tables(self, schema: Optional[str] = None) -> Any:
        params = {"schema": schema} if schema else None
        for path in ("/metadata/tables", "/api/metadata/tables", "/tables"):
            try:
                return await self.request("GET", path, params=params, use_cache=True)
            except LogoRestError as e:
                if e.status_code not in (404, 405):
                    raise
        return []

    async def metadata_columns(self, table: Optional[str] = None) -> Any:
        params = {"table": table} if table else None
        for path in ("/metadata/columns", "/api/metadata/columns", "/columns"):
            try:
                return await self.request("GET", path, params=params, use_cache=True)
            except LogoRestError as e:
                if e.status_code not in (404, 405):
                    raise
        return []

    async def list_companies(self) -> Any:
        for path in ("/companies", "/api/companies", "/firms", "/metadata/firms"):
            try:
                return await self.request("GET", path, use_cache=True)
            except LogoRestError as e:
                if e.status_code not in (404, 405):
                    raise
        return []

    async def list_periods(self, firm_no: Optional[str] = None) -> Any:
        params = {"firm_no": firm_no} if firm_no else None
        for path in ("/periods", "/api/periods", "/metadata/periods"):
            try:
                return await self.request("GET", path, params=params, use_cache=True)
            except LogoRestError as e:
                if e.status_code not in (404, 405):
                    raise
        return []


_client: Optional[LogoRestClient] = None


def get_logo_client() -> LogoRestClient:
    global _client
    if _client is None:
        _client = LogoRestClient()
    return _client
