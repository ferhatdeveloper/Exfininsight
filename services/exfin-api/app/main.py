"""EXFIN API — FastAPI application entry (canonical Logo / EXFIN gateway)."""

from __future__ import annotations

import asyncio
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.clients.logo_rest import get_logo_client
from app.config import get_settings
from app.logging_config import setup_logging
from app.realtime.poller import get_realtime_poller
from app.routers import (
    ai,
    auth,
    bi_users,
    companies,
    connections,
    database,
    health,
    host_admin,
    jobs,
    logo_users,
    metrics_router,
    queries,
    realtime,
    schema,
    setup,
)

logger = logging.getLogger(__name__)

# Object / REST router opsiyonel — eksik schema/catalog API boot'unu engellemesin
try:
    from app.routers import logo_object as logo_object
except Exception as e:  # pragma: no cover
    logo_object = None  # type: ignore
    logging.getLogger(__name__).error("logo_object router load failed: %s", e)

try:
    from app.routers import logo_rest as logo_rest
except Exception as e:  # pragma: no cover
    logo_rest = None  # type: ignore
    logging.getLogger(__name__).error("logo_rest router load failed: %s", e)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    setup_logging(settings.log_level)
    logo = get_logo_client()
    await logo.start()
    poller = get_realtime_poller()
    await poller.start()
    rabbit_cfg = bool((getattr(settings, "rabbitmq_url", "") or "").strip())
    logger.info(
        "exfin-api v%s starting | mssql_env=%s | pg=%s | multi_firma=on | "
        "logo_rest=%s | logo_object=%s | realtime=sse_cache | "
        "poller=%s | rabbitmq=%s | local_mirror=off | port=%s",
        __version__,
        settings.mssql_configured,
        bool(settings.pg_url),
        bool(settings.logo_rest_base_url),
        settings.logo_object_enabled,
        settings.realtime_poller_enabled,
        "configured" if rabbit_cfg else "off",
        settings.api_port,
    )
    if getattr(settings, "queries_github_sync_on_start", False) and (
        getattr(settings, "queries_github_token", "") or ""
    ).strip():
        try:
            from app.clients.github_queries_sync import sync_queries_from_github

            sync_res = await sync_queries_from_github(settings)
            logger.info(
                "queries github sync_on_start ok=%s written=%s",
                sync_res.get("ok"),
                sync_res.get("files_written"),
            )
        except Exception as e:
            logger.warning("queries github sync_on_start failed: %s", e)

    try:
        from app.clients.cloudflare_tunnel import get_tunnel_manager

        mgr = get_tunnel_manager()
        if mgr.has_named_token():
            named = (
                os.environ.get("PUBLIC_API_URL")
                or os.environ.get("EXFIN_PUBLIC_API_URL")
                or ""
            ).strip().rstrip("/")
            if not named:
                try:
                    from app.config import resolve_base_dir

                    env_file = resolve_base_dir() / ".env"
                    if env_file.is_file():
                        for line in env_file.read_text(encoding="utf-8").splitlines():
                            raw = line.strip()
                            if raw.startswith("PUBLIC_API_URL=") or raw.startswith(
                                "EXFIN_PUBLIC_API_URL="
                            ):
                                named = raw.split("=", 1)[1].strip().strip('"').rstrip("/")
                                if named:
                                    break
                except Exception:
                    named = ""
            st = await asyncio.to_thread(
                mgr.start,
                api_port=int(settings.api_port or 8000),
                prefer_named=True,
                named_url=str(named or ""),
            )
            logger.info(
                "cloudflared named autostart mode=%s running=%s",
                st.mode,
                st.running,
            )
    except Exception as e:
        logger.warning("cloudflared named autostart failed: %s", e)

    stop_bg = asyncio.Event()

    async def _lanly_publish_loop() -> None:
        while not stop_bg.is_set():
            try:
                from app.clients.lanly_hostname import (
                    ensure_named_tunnel,
                    publish_hostname,
                )

                await asyncio.to_thread(publish_hostname)
                await asyncio.to_thread(ensure_named_tunnel, int(settings.api_port or 8000))
            except Exception as e:
                logger.warning("lanly hostname publish tick failed: %s", e)
            try:
                await asyncio.wait_for(stop_bg.wait(), timeout=45)
                break
            except asyncio.TimeoutError:
                pass

    async def _object_recycle_loop() -> None:
        while not stop_bg.is_set():
            try:
                await asyncio.wait_for(stop_bg.wait(), timeout=60)
                break
            except asyncio.TimeoutError:
                pass
            try:
                from app.clients.logo_object_adapter import get_logo_object_adapter

                adapter = get_logo_object_adapter()
                if adapter.enabled:
                    adapter.recycle_after_idle(reopen=True)
            except Exception as e:
                logger.warning("logo object recycle tick failed: %s", e)

    async def _github_sync_loop() -> None:
        while not stop_bg.is_set():
            minutes = int(getattr(get_settings(), "queries_github_sync_interval_minutes", 0) or 0)
            wait_s = max(60, minutes * 60) if minutes > 0 else 60
            try:
                await asyncio.wait_for(stop_bg.wait(), timeout=wait_s)
                break
            except asyncio.TimeoutError:
                pass
            if minutes <= 0:
                continue
            token = (getattr(get_settings(), "queries_github_token", "") or "").strip()
            if not token:
                continue
            try:
                from app.clients.github_queries_sync import sync_queries_from_github

                sync_res = await sync_queries_from_github(get_settings())
                logger.info(
                    "queries github interval sync ok=%s written=%s",
                    sync_res.get("ok"),
                    sync_res.get("files_written"),
                )
            except Exception as e:
                logger.warning("queries github interval sync failed: %s", e)

    recycle_task = asyncio.create_task(_object_recycle_loop())
    github_task = asyncio.create_task(_github_sync_loop())
    lanly_task = asyncio.create_task(_lanly_publish_loop())
    yield
    stop_bg.set()
    recycle_task.cancel()
    github_task.cancel()
    lanly_task.cancel()
    await poller.stop()
    await logo.stop()
    logger.info("exfin-api stopped")


def create_app() -> FastAPI:
    settings = get_settings()
    setup_logging(settings.log_level)

    app = FastAPI(
        title="EXFIN API",
        description=(
            "Canonical EXFIN / Logo gateway. Multi-firma: per-tenant MSSQL (+ optional "
            "Logo) credentials via /api/v1/connections; resolve with X-Tenant-Code / "
            "X-Firm-Code. Query pool + MSSQL (+ TTL cache) primary — Logo Object NOT on "
            "pool run. Realtime = SSE + cache invalidation (no local ERP mirror). "
            "Optional RabbitMQ (RABBITMQ_URL) for heavy async report jobs."
        ),
        version=__version__,
        lifespan=lifespan,
    )

    origins = settings.cors_origin_list
    # credentials=True iken allow_origins=["*"] tarayıcıda reddedilir.
    # lanly.app BI + localhost için regex; aksi halde açık liste.
    if not origins or origins == ["*"]:
        app.add_middleware(
            CORSMiddleware,
            allow_origin_regex=(
                r"https://([a-zA-Z0-9-]+\.)*lanly\.app"
                r"|https://([a-zA-Z0-9-]+\.)*retailex\.app"
                r"|http://(localhost|127\.0\.0\.1)(:\d+)?"
            ),
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )
    else:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    app.include_router(health.router)
    app.include_router(setup.router)
    app.include_router(host_admin.router)
    app.include_router(metrics_router.router)
    app.include_router(auth.router)
    app.include_router(connections.router)
    app.include_router(database.router)
    app.include_router(companies.router)
    app.include_router(queries.router)
    app.include_router(jobs.router)
    app.include_router(realtime.router)
    if logo_rest is not None:
        app.include_router(logo_rest.router)
        if hasattr(logo_rest, "alias_router"):
            app.include_router(logo_rest.alias_router)
    if logo_object is not None:
        app.include_router(logo_object.router)
    app.include_router(logo_users.router)
    app.include_router(bi_users.router)
    app.include_router(schema.router)
    app.include_router(ai.router)

    @app.get("/")
    async def root():
        return {
            "service": "exfin-api",
            "version": __version__,
            "docs": "/docs",
            "health": "/api/v1/health",
            "setup": "/api/v1/setup/status",
            "host_admin": "/api/v1/host/status",
            "metrics": "/metrics",
            "query_pool": "/api/v1/queries",
            "connections": "/api/v1/connections",
            "realtime": "/api/v1/realtime/events",
            "realtime_mode": "sse_cache",
            "realtime_note": "SSE + Redis cache; SignalR yok. RabbitMQ opsiyonel (ağır rapor job)",
            "jobs": "/api/v1/jobs/reports",
            "rabbitmq_optional": True,
            "local_mirror": False,
            "pool_runtime": "mssql_only",
            "multi_firma": True,
            "logo_identify": "/api/v1/auth/logo-identify",
            "logo_login": "/api/v1/auth/logo-login",
            "multi_api_firms": True,
            "logo_rest": "/api/v1/logo/rest",
            "logo_rest_schema": "/api/v1/logo/rest/schema",
            "logo_object": "/api/v1/logo/object",
            "logo_object_schema": "/api/v1/logo/object/schema",
            "logo_object_documents": "/api/v1/logo/object/documents",
            "logo_object_write_from_query": "/api/v1/logo/object/write-from-query",
            "logo_object_enabled": settings.logo_object_enabled,
            "logo_object_write_enabled": bool(
                settings.logo_object_enabled and settings.logo_object_write_enabled
            ),
            "logo_object_read_via_object": bool(
                settings.logo_object_enabled
                and getattr(settings, "logo_object_read_via_object", False)
            ),
            "logo_object_idle_policy": getattr(
                settings, "logo_object_idle_policy", "serialize"
            )
            or "serialize",
            "logo_object_on_pool_run": False,
            "primary_read": "mssql",
            "mssql_dml": False,
            "mssql_env_fallback": settings.mssql_configured,
            "allow_env_connection_fallback": settings.allow_env_connection_fallback,
            "port": settings.api_port,
        }

    return app


app = create_app()
