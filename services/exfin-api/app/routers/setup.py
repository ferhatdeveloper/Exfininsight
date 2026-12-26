"""İlk kurulum / API setup — .env yazar, Object DLL yolunu alır."""

from __future__ import annotations

import logging
import re
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.config import Settings, get_settings, resolve_base_dir

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/setup", tags=["setup"])

# Frozen: EXE kurulum dizini (.env + data), PyInstaller temp değil
_BASE_DIR = resolve_base_dir()
_ENV_PATH = _BASE_DIR / ".env"
_SETUP_MARKER = _BASE_DIR / "data" / "setup.completed"

# Keys the wizard may write (whitelist)
_ENV_KEYS = (
    "API_HOST",
    "API_PORT",
    "CORS_ORIGINS",
    "AUTH_REQUIRED",
    "JWT_SECRET",
    "API_KEY",
    "MSSQL_HOST",
    "MSSQL_PORT",
    "MSSQL_DATABASE",
    "MSSQL_USER",
    "MSSQL_PASSWORD",
    "MSSQL_DRIVER",
    "MSSQL_ENCRYPT",
    "MSSQL_TRUST_SERVER_CERTIFICATE",
    "LOGO_REST_BASE_URL",
    "LOGO_REST_USERNAME",
    "LOGO_REST_PASSWORD",
    "LOGO_REST_API_KEY",
    "LOGO_OBJECT_ENABLED",
    "LOGO_OBJECT_WRITE_ENABLED",
    "LOGO_OBJECT_READ_VIA_OBJECT",
    "LOGO_OBJECT_IDLE_POLICY",
    "LOGO_OBJECT_MAX_CONCURRENT",
    "LOGO_OBJECT_WRITE_QUEUE",
    "LOGO_OBJECT_PROGID",
    "LOGO_OBJECT_DLL_PATH",
    "LOGO_OBJECT_EXE_PATH",
    "LOGO_OBJECT_MODE",
    "LOGO_OBJECT_HTTP_URL",
    "LOGO_OBJECT_HTTP_TOKEN",
    "LOGO_OBJECT_FIRM_NO",
    "LOGO_OBJECT_PERIOD",
    "LOGO_OBJECT_USERNAME",
    "LOGO_OBJECT_PASSWORD",
    "LOGO_OBJECT_TIMEOUT_SEC",
    "LOGO_OBJECT_SESSION_HOURS",
    "LOGO_OBJECT_MAX_MEMORY_MB",
    "LOGO_OBJECT_CUSTOM_METHODS",
    "DEFAULT_FIRM_NO",
    "DEFAULT_PERIOD",
    "FIRM_NO",
    "PERIOD",
    "TENANT_CODE",
    "TENANT_NAME",
    "POSTGRES_URL",
    "AUTH_AI_URL",
    "ALLOW_ENV_CONNECTION_FALLBACK",
    "SETUP_COMPLETED",
    "REDIS_URL",
    "RABBITMQ_URL",
    "RABBITMQ_REPORT_QUEUE",
    "QUERIES_GITHUB_TOKEN",
    "QUERIES_GITHUB_OWNER",
    "QUERIES_GITHUB_REPO",
    "QUERIES_GITHUB_PATH",
    "QUERIES_GITHUB_REF",
    "QUERIES_GITHUB_SYNC_ON_START",
    "QUERIES_GITHUB_SYNC_INTERVAL_MINUTES",
    "QUERY_CACHE_TTL_SEC",
    "DATA_SYNC_INTERVAL_MINUTES",
    "PUBLIC_API_URL",
    "EXFIN_PUBLIC_API_URL",
)


class SetupPayload(BaseModel):
    # Server
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5180,"
        "http://127.0.0.1:5180"
    )
    auth_required: bool = False
    jwt_secret: str = ""
    api_key: str = ""

    # Firma (bir kez)
    tenant_code: str = ""
    tenant_name: str = ""

    # MSSQL
    mssql_host: str = ""
    mssql_port: int = 1433
    mssql_database: str = ""
    mssql_user: str = ""
    mssql_password: str = ""
    mssql_driver: str = "ODBC Driver 17 for SQL Server"
    mssql_encrypt: bool = False
    mssql_trust_server_certificate: bool = True
    # True: firm_connections.json'a da yaz
    register_connection: bool = True

    # LOGO REST (optional)
    logo_rest_base_url: str = ""
    logo_rest_username: str = ""
    logo_rest_password: str = ""
    logo_rest_api_key: str = ""

    # Logo Object
    logo_object_enabled: bool = False
    logo_object_write_enabled: bool = False
    logo_object_read_via_object: bool = False
    logo_object_idle_policy: str = "serialize"
    logo_object_max_concurrent: int = 1
    logo_object_write_queue: str = "exfin.object.writes"
    logo_object_progid: str = "UnityObjects.UnityApplication"
    logo_object_dll_path: str = ""
    logo_object_exe_path: str = ""
    logo_object_mode: str = "auto"
    logo_object_http_url: str = ""
    logo_object_http_token: str = ""
    logo_object_firm_no: str = "001"
    logo_object_period: str = "01"
    logo_object_username: str = ""
    logo_object_password: str = ""
    logo_object_timeout_sec: float = 120.0
    logo_object_session_hours: float = 6.0
    logo_object_max_memory_mb: int = 1024
    logo_object_custom_methods: str = ""

    # Defaults
    default_firm_no: str = "001"
    default_period: str = "01"
    postgres_url: str = ""
    auth_ai_url: str = "http://localhost:3001/ai/nl-to-sql"
    allow_env_connection_fallback: bool = True
    query_cache_ttl_sec: int = 300
    data_sync_interval_minutes: int = 15
    queries_github_sync_interval_minutes: int = 0

    mark_completed: bool = True


class MssqlTestPayload(BaseModel):
    host: str
    port: int = 1433
    database: str
    username: str = ""
    password: str = ""
    driver: str = "ODBC Driver 17 for SQL Server"
    encrypt: bool = False
    trust_server_certificate: bool = True


class ObjectPathCheck(BaseModel):
    dll_path: str = ""
    exe_path: str = ""


class ObjectLoginTestPayload(BaseModel):
    username: str = ""
    password: str = ""
    firm_no: str = "001"
    period: str = "01"
    progid: str = "UnityObjects.UnityApplication"


def _bool_env(v: bool) -> str:
    return "true" if v else "false"


def _quote_env(value: str) -> str:
    """Escape values that need quotes in .env (once). Pass already-normalized paths."""
    if value is None:
        return ""
    s = str(value)
    if not s:
        return ""
    if any(c in s for c in (' ', '#', '"', "'", '\\', '\n', '=')):
        escaped = s.replace("\\", "\\\\").replace('"', '\\"')
        return f'"{escaped}"'
    return s


def _unquote_env(raw: str) -> str:
    """Strip surrounding quotes and unescape \\\\ → \\ , \\\" → \"."""
    s = (raw or "").strip()
    if not s:
        return ""
    if len(s) >= 2 and s[0] == '"' and s[-1] == '"':
        inner = s[1:-1]
        out: list[str] = []
        i = 0
        while i < len(inner):
            if inner[i] == "\\" and i + 1 < len(inner) and inner[i + 1] in ("\\", '"'):
                out.append(inner[i + 1])
                i += 2
                continue
            out.append(inner[i])
            i += 1
        return "".join(out)
    if len(s) >= 2 and s[0] == "'" and s[-1] == "'":
        return s[1:-1]
    return s


def _normalize_windows_path(path: str) -> str:
    """Collapse double-escaped paths (C:\\\\LOGO → C:\\LOGO). Restore UNC \\\\ prefix."""
    s = _unquote_env(path).strip().replace("/", "\\")
    if not s:
        return ""
    while "\\\\" in s:
        s = s.replace("\\\\", "\\")
    # UNC: \\\\server\\share → \\server\\share after collapse; restore leading \\
    if len(s) >= 2 and s[0] == "\\" and s[1] not in ("\\", ":"):
        s = "\\" + s
    return s


_PATH_ENV_KEYS = frozenset(
    {
        "LOGO_OBJECT_DLL_PATH",
        "LOGO_OBJECT_EXE_PATH",
    }
)


def _read_env_map(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.is_file():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        raw = line.strip()
        if not raw or raw.startswith("#"):
            continue
        if "=" not in raw:
            continue
        key, _, val = raw.partition("=")
        key = key.strip()
        val = _unquote_env(val)
        if key in _PATH_ENV_KEYS:
            val = _normalize_windows_path(val)
        out[key] = val
    return out


def _write_env_merged(updates: dict[str, str]) -> Path:
    existing_lines: list[str] = []
    if _ENV_PATH.is_file():
        existing_lines = _ENV_PATH.read_text(encoding="utf-8").splitlines()
    elif (_BASE_DIR / ".env.example").is_file():
        existing_lines = (_BASE_DIR / ".env.example").read_text(encoding="utf-8").splitlines()

    seen: set[str] = set()
    new_lines: list[str] = []
    key_re = re.compile(r"^([A-Za-z_][A-Za-z0-9_]*)=")

    for line in existing_lines:
        m = key_re.match(line.strip()) if line.strip() and not line.strip().startswith("#") else None
        if m:
            key = m.group(1)
            if key in updates:
                new_lines.append(f"{key}={_quote_env(updates[key])}")
                seen.add(key)
                continue
        new_lines.append(line)

    for key, val in updates.items():
        if key not in seen and key in _ENV_KEYS:
            new_lines.append(f"{key}={_quote_env(val)}")

    _ENV_PATH.parent.mkdir(parents=True, exist_ok=True)
    _ENV_PATH.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
    return _ENV_PATH


def _payload_to_env(p: SetupPayload, settings: Settings) -> dict[str, str]:
    jwt = (p.jwt_secret or "").strip() or settings.jwt_secret
    return {
        "API_HOST": p.api_host,
        "API_PORT": str(p.api_port),
        "CORS_ORIGINS": p.cors_origins,
        "AUTH_REQUIRED": _bool_env(p.auth_required),
        "JWT_SECRET": jwt,
        "API_KEY": p.api_key or "",
        "MSSQL_HOST": p.mssql_host,
        "MSSQL_PORT": str(p.mssql_port),
        "MSSQL_DATABASE": p.mssql_database,
        "MSSQL_USER": p.mssql_user,
        "MSSQL_PASSWORD": p.mssql_password,
        "MSSQL_DRIVER": p.mssql_driver,
        "MSSQL_ENCRYPT": _bool_env(p.mssql_encrypt),
        "MSSQL_TRUST_SERVER_CERTIFICATE": _bool_env(p.mssql_trust_server_certificate),
        "LOGO_REST_BASE_URL": p.logo_rest_base_url,
        "LOGO_REST_USERNAME": p.logo_rest_username,
        "LOGO_REST_PASSWORD": p.logo_rest_password,
        "LOGO_REST_API_KEY": p.logo_rest_api_key,
        "LOGO_OBJECT_ENABLED": _bool_env(p.logo_object_enabled),
        "LOGO_OBJECT_WRITE_ENABLED": _bool_env(
            p.logo_object_write_enabled if p.logo_object_enabled else False
        ),
        "LOGO_OBJECT_READ_VIA_OBJECT": _bool_env(
            p.logo_object_read_via_object if p.logo_object_enabled else False
        ),
        "LOGO_OBJECT_IDLE_POLICY": (
            (p.logo_object_idle_policy or "serialize").strip().lower()
            if (p.logo_object_idle_policy or "").strip().lower()
            in ("serialize", "reject", "queue")
            else "serialize"
        ),
        "LOGO_OBJECT_MAX_CONCURRENT": str(
            max(1, int(p.logo_object_max_concurrent or 1))
        ),
        "LOGO_OBJECT_WRITE_QUEUE": (
            (p.logo_object_write_queue or "exfin.object.writes").strip()
            or "exfin.object.writes"
        ),
        "LOGO_OBJECT_PROGID": p.logo_object_progid or "UnityObjects.UnityApplication",
        "LOGO_OBJECT_DLL_PATH": _normalize_windows_path(p.logo_object_dll_path or ""),
        "LOGO_OBJECT_EXE_PATH": _normalize_windows_path(p.logo_object_exe_path or ""),
        "LOGO_OBJECT_MODE": p.logo_object_mode or "auto",
        "LOGO_OBJECT_HTTP_URL": p.logo_object_http_url,
        "LOGO_OBJECT_HTTP_TOKEN": p.logo_object_http_token,
        "LOGO_OBJECT_FIRM_NO": p.logo_object_firm_no or "001",
        "LOGO_OBJECT_PERIOD": p.logo_object_period or "01",
        "LOGO_OBJECT_USERNAME": p.logo_object_username,
        "LOGO_OBJECT_PASSWORD": p.logo_object_password,
        "LOGO_OBJECT_TIMEOUT_SEC": str(p.logo_object_timeout_sec),
        "LOGO_OBJECT_SESSION_HOURS": str(
            max(0.0, float(p.logo_object_session_hours if p.logo_object_session_hours is not None else 6))
        ),
        "LOGO_OBJECT_MAX_MEMORY_MB": str(
            max(0, int(p.logo_object_max_memory_mb if p.logo_object_max_memory_mb is not None else 1024))
        ),
        "LOGO_OBJECT_CUSTOM_METHODS": (p.logo_object_custom_methods or "").strip(),
        "DEFAULT_FIRM_NO": p.default_firm_no or "001",
        "DEFAULT_PERIOD": p.default_period or "01",
        "FIRM_NO": p.default_firm_no or "001",
        "PERIOD": p.default_period or "01",
        "TENANT_CODE": (p.tenant_code or "").strip().upper(),
        "TENANT_NAME": (p.tenant_name or "").strip(),
        "POSTGRES_URL": p.postgres_url,
        "AUTH_AI_URL": p.auth_ai_url,
        "ALLOW_ENV_CONNECTION_FALLBACK": _bool_env(p.allow_env_connection_fallback),
        "QUERY_CACHE_TTL_SEC": str(
            max(0, int(p.query_cache_ttl_sec if p.query_cache_ttl_sec is not None else 300))
        ),
        "DATA_SYNC_INTERVAL_MINUTES": str(
            max(
                0,
                min(
                    24 * 60,
                    int(
                        p.data_sync_interval_minutes
                        if p.data_sync_interval_minutes is not None
                        else 15
                    ),
                ),
            )
        ),
        "QUERIES_GITHUB_SYNC_INTERVAL_MINUTES": str(
            max(
                0,
                min(
                    24 * 60,
                    int(
                        p.queries_github_sync_interval_minutes
                        if p.queries_github_sync_interval_minutes is not None
                        else 0
                    ),
                ),
            )
        ),
        "SETUP_COMPLETED": "true" if p.mark_completed else "false",
    }


def _is_setup_completed(settings: Settings) -> bool:
    if getattr(settings, "setup_completed", False):
        return True
    if _SETUP_MARKER.is_file():
        return True
    env = _read_env_map(_ENV_PATH)
    if env.get("SETUP_COMPLETED", "").lower() in ("1", "true", "yes"):
        return True
    # Heuristic: already has MSSQL + decided object flag in .env
    if env.get("MSSQL_HOST") and env.get("MSSQL_DATABASE") and "LOGO_OBJECT_ENABLED" in env:
        return True
    return False


@router.get("/status")
async def setup_status(settings: Settings = Depends(get_settings)):
    env = _read_env_map(_ENV_PATH)
    dll = env.get("LOGO_OBJECT_DLL_PATH") or getattr(settings, "logo_object_dll_path", "") or ""
    exe = env.get("LOGO_OBJECT_EXE_PATH") or settings.logo_object_exe_path or ""
    return {
        "completed": _is_setup_completed(settings),
        "env_file": str(_ENV_PATH),
        "env_exists": _ENV_PATH.is_file(),
        "mssql_configured": settings.mssql_configured,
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
        "logo_object_max_concurrent": int(
            getattr(settings, "logo_object_max_concurrent", 1) or 1
        ),
        "logo_object_session_hours": float(
            getattr(settings, "logo_object_session_hours", 6) or 0
        ),
        "logo_object_max_memory_mb": int(
            getattr(settings, "logo_object_max_memory_mb", 1024) or 0
        ),
        "logo_object_timeout_sec": float(
            getattr(settings, "logo_object_timeout_sec", 120) or 120
        ),
        "data_sync_interval_minutes": int(
            getattr(settings, "data_sync_interval_minutes", 15) or 0
        ),
        "query_cache_ttl_sec": int(getattr(settings, "query_cache_ttl_sec", 300) or 0),
        "queries_github_sync_interval_minutes": int(
            getattr(settings, "queries_github_sync_interval_minutes", 0) or 0
        ),
        "logo_object_dll_path": dll,
        "logo_object_exe_path": exe,
        "logo_object_progid": settings.logo_object_progid,
        "logo_object_dll_exists": bool(dll) and Path(dll).is_file(),
        "logo_object_exe_exists": bool(exe) and Path(exe).is_file(),
        "primary_read": "mssql",
        "mssql_dml": False,
        "current": {
            "api_host": settings.host,
            "api_port": settings.port,
            "mssql_host": settings.mssql_host,
            "mssql_port": settings.mssql_port,
            "mssql_database": settings.mssql_database,
            "mssql_user": settings.mssql_user,
            "mssql_driver": settings.mssql_driver,
            "logo_rest_base_url": settings.logo_rest_base_url,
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
            "logo_object_max_concurrent": int(
                getattr(settings, "logo_object_max_concurrent", 1) or 1
            ),
            "logo_object_session_hours": float(
                getattr(settings, "logo_object_session_hours", 6) or 0
            ),
            "logo_object_max_memory_mb": int(
                getattr(settings, "logo_object_max_memory_mb", 1024) or 0
            ),
            "logo_object_timeout_sec": float(
                getattr(settings, "logo_object_timeout_sec", 120) or 120
            ),
            "data_sync_interval_minutes": int(
                getattr(settings, "data_sync_interval_minutes", 15) or 0
            ),
            "query_cache_ttl_sec": int(
                getattr(settings, "query_cache_ttl_sec", 300) or 0
            ),
            "queries_github_sync_interval_minutes": int(
                getattr(settings, "queries_github_sync_interval_minutes", 0) or 0
            ),
            "logo_object_write_queue": getattr(
                settings, "logo_object_write_queue", "exfin.object.writes"
            )
            or "exfin.object.writes",
            "logo_object_progid": settings.logo_object_progid,
            "logo_object_dll_path": dll,
            "logo_object_exe_path": exe,
            "logo_object_mode": settings.logo_object_mode,
            "logo_object_custom_methods": getattr(
                settings, "logo_object_custom_methods", ""
            )
            or "",
            "logo_object_firm_no": settings.logo_object_firm_no,
            "logo_object_period": settings.logo_object_period,
            "primary_read": "mssql",
            "default_firm_no": settings.default_firm_no,
            "default_period": settings.default_period,
            "tenant_code": getattr(settings, "tenant_code", "") or "",
            "tenant_name": getattr(settings, "tenant_name", "") or "",
            "postgres_url": settings.pg_url,
            "auth_ai_url": settings.auth_ai_url,
            "realtime_mode": "sse_cache",
            "redis_configured": bool(getattr(settings, "redis_url", "") or ""),
            "rabbitmq_configured": bool(getattr(settings, "rabbitmq_url", "") or ""),
            "mssql_dml": False,
        },
    }


@router.post("/apply")
async def setup_apply(body: SetupPayload, settings: Settings = Depends(get_settings)):
    if not body.mssql_host or not body.mssql_database:
        raise HTTPException(status_code=400, detail="MSSQL host ve database zorunlu")

    tenant_code = (body.tenant_code or "").strip().upper()
    tenant_name = (body.tenant_name or "").strip()
    if tenant_name and not tenant_code:
        # İsimden basit kod
        import re

        slug = re.sub(r"[^A-Z0-9]+", "_", tenant_name.upper()).strip("_")
        tenant_code = (slug[:24] or "FIRMA")
        body.tenant_code = tenant_code
    if tenant_code:
        body.tenant_code = tenant_code

    if body.logo_object_enabled:
        if not (body.logo_object_username or "").strip() or not (body.logo_object_password or ""):
            raise HTTPException(
                status_code=400,
                detail="Logo Object açık: LOGO_OBJECT_USERNAME ve LOGO_OBJECT_PASSWORD zorunlu",
            )
        dll = _normalize_windows_path(body.logo_object_dll_path or "")
        exe = _normalize_windows_path(body.logo_object_exe_path or "")
        body.logo_object_dll_path = dll
        body.logo_object_exe_path = exe
        mode = (body.logo_object_mode or "auto").lower()
        if mode in ("auto", "com", "exe") and not dll and not exe and mode != "http":
            if mode == "exe" and not exe:
                raise HTTPException(
                    status_code=400,
                    detail="Logo Object açık (exe): LOGO_OBJECT_EXE_PATH veya DLL yolu gerekli",
                )
            if mode in ("auto", "com") and not dll and not body.logo_object_progid:
                raise HTTPException(
                    status_code=400,
                    detail="Logo Object açık: Object DLL yolu veya ProgID gerekli",
                )
        if dll and not Path(dll).is_file():
            raise HTTPException(
                status_code=400,
                detail=f"Object DLL bulunamadı: {dll}",
            )
        if exe and not Path(exe).is_file():
            raise HTTPException(
                status_code=400,
                detail=f"Object EXE bulunamadı: {exe}",
            )

    # MSSQL bilgileri yanlışsa kayıt yok
    try:
        from app.clients.mssql import get_mssql_client

        await get_mssql_client().test_connection(
            host=body.mssql_host,
            port=int(body.mssql_port or 1433),
            database=body.mssql_database,
            user=body.mssql_user or "",
            password=body.mssql_password or "",
            driver=body.mssql_driver or None,
            encrypt=bool(body.mssql_encrypt),
            trust_server_certificate=bool(body.mssql_trust_server_certificate),
        )
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"SQL bilgileri doğru değil — kayıt yapılmaz: {e}",
        ) from e

    updates = _payload_to_env(body, settings)
    path = _write_env_merged(updates)

    if body.mark_completed:
        _SETUP_MARKER.parent.mkdir(parents=True, exist_ok=True)
        _SETUP_MARKER.write_text("ok\n", encoding="utf-8")

    connection_id = None
    if body.register_connection and tenant_code and body.mssql_host and body.mssql_database:
        try:
            from app.clients.connections import get_connection_store

            store = get_connection_store()
            conn = await store.upsert(
                {
                    "tenant_code": tenant_code,
                    "name": tenant_name or tenant_code,
                    "firm_no": body.default_firm_no or "001",
                    "period": body.default_period or "01",
                    "mssql_host": body.mssql_host,
                    "mssql_port": body.mssql_port,
                    "mssql_database": body.mssql_database,
                    "mssql_user": body.mssql_user,
                    "mssql_password": body.mssql_password,
                    "mssql_driver": body.mssql_driver,
                    "mssql_encrypt": body.mssql_encrypt,
                    "mssql_trust_server_certificate": body.mssql_trust_server_certificate,
                    "is_active": True,
                    "is_default": True,
                }
            )
            connection_id = conn.id
        except Exception as e:  # noqa: BLE001
            logger.warning("setup connection register failed: %s", e)

    get_settings.cache_clear()
    new_settings = get_settings()
    logger.info(
        "Setup applied → %s | tenant=%s | mssql=%s | object=%s write=%s dll=%s",
        path,
        tenant_code or "-",
        new_settings.mssql_configured,
        new_settings.logo_object_enabled,
        new_settings.logo_object_write_enabled,
        updates.get("LOGO_OBJECT_DLL_PATH") or "-",
    )

    return {
        "success": True,
        "env_file": str(path),
        "completed": body.mark_completed,
        "tenant_code": tenant_code or None,
        "tenant_name": tenant_name or None,
        "connection_id": connection_id,
        "restart_required": True,
        "realtime_mode": "sse_cache",
        "message": (
            "Ayarlar .env dosyasına yazıldı. "
            "EXFIN API sürecini yeniden başlatın ki Object DLL / MSSQL yüklensin. "
            "Realtime: SSE + Redis (REDIS_URL opsiyonel). "
            "Ağır rapor job: RABBITMQ_URL opsiyonel (SSE kararını değiştirmez)."
        ),
        "status": await setup_status(new_settings),
    }


@router.post("/test-mssql")
async def setup_test_mssql(body: MssqlTestPayload):
    try:
        import pyodbc  # type: ignore
    except ImportError as e:
        raise HTTPException(
            status_code=501,
            detail="pyodbc yüklü değil. pip install pyodbc",
        ) from e

    from app.clients.odbc_driver import connect_with_driver_fallback, resolve_mssql_driver

    driver = resolve_mssql_driver(body.driver)
    try:
        conn = connect_with_driver_fallback(
            pyodbc,
            host=body.host,
            port=int(body.port),
            database=body.database,
            user=body.username,
            password=body.password,
            driver=driver,
            encrypt=bool(body.encrypt),
            trust=bool(body.trust_server_certificate),
            timeout=8,
        )
        cur = conn.cursor()
        cur.execute("SELECT 1")
        cur.fetchone()
        cur.close()
        conn.close()
        return {"success": True, "message": "MSSQL bağlantısı başarılı"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"MSSQL test başarısız: {e}") from e


@router.post("/check-object-paths")
async def setup_check_object_paths(body: ObjectPathCheck):
    dll = _normalize_windows_path(body.dll_path or "")
    exe = _normalize_windows_path(body.exe_path or "")
    return {
        "dll_path": dll,
        "dll_exists": bool(dll) and Path(dll).is_file(),
        "exe_path": exe,
        "exe_exists": bool(exe) and Path(exe).is_file(),
        "hint": (
            r"Örnek: C:\LOGO\TIGERWINGS\LOBJECTS.dll — 80040154 ise "
            r"regsvr32 / LOBJECTS.exe /RegServer; ProgID=UnityObjects.UnityApplication"
        ),
    }


class CloudflareTunnelBody(BaseModel):
    """Opt-in: Public IP yok — Cloudflare Tunnel ile API’yi dışa aç."""

    enabled: bool = True
    prefer_named: bool = True
    force_quick: bool = False
    api_port: int | None = None


def _public_api_from_env() -> str:
    env = _read_env_map(_ENV_PATH)
    return (
        env.get("PUBLIC_API_URL")
        or env.get("EXFIN_PUBLIC_API_URL")
        or ""
    ).strip().rstrip("/")


def _merge_public_api_url(url: str) -> None:
    u = (url or "").strip().rstrip("/")
    if not u:
        return
    updates = {
        "PUBLIC_API_URL": u,
        "EXFIN_PUBLIC_API_URL": u,
    }
    try:
        _write_env_merged(updates)
    except Exception as e:  # noqa: BLE001
        logger.warning("PUBLIC_API_URL write failed: %s", e)


@router.get("/cloudflare-tunnel")
async def cloudflare_tunnel_status(settings: Settings = Depends(get_settings)):
    from app.clients.cloudflare_tunnel import get_tunnel_manager

    mgr = get_tunnel_manager()
    named = _public_api_from_env()
    st = mgr.status(api_port=int(settings.port or 8000), public_api_url=named)
    return {"success": True, **st.as_dict(), "named_hint": named or None}


@router.post("/cloudflare-tunnel")
async def cloudflare_tunnel_apply(
    body: CloudflareTunnelBody,
    settings: Settings = Depends(get_settings),
):
    """Başlat / durdur. Named (*.lanly.app) tercih; yoksa quick tunnel."""
    from app.clients.cloudflare_tunnel import get_tunnel_manager

    mgr = get_tunnel_manager()
    port = int(body.api_port or settings.port or 8000)
    named = _public_api_from_env()

    if not body.enabled:
        st = mgr.stop()
        return {
            "success": True,
            "message": "Tunnel durduruldu (named URL korunur).",
            **st.as_dict(),
        }

    st = mgr.start(
        api_port=port,
        prefer_named=bool(body.prefer_named),
        named_url=named,
        force_quick=bool(body.force_quick),
    )
    if st.error and not st.public_url:
        raise HTTPException(status_code=400, detail=st.error or "Tunnel başlatılamadı")

    if st.public_url and st.mode == "quick":
        _merge_public_api_url(st.public_url)

    return {
        "success": True,
        "message": (
            f"Tunnel hazır ({st.mode}): {st.public_url}"
            if st.public_url
            else "Tunnel isteği işlendi"
        ),
        **st.as_dict(),
    }


@router.post("/test-object")
async def setup_test_object(body: ObjectLoginTestPayload):
    """Logo Object COM Login — kullanici/sifre dogrulama (Setup / admin)."""
    from app.clients.logo_object_adapter import get_logo_object_adapter

    adapter = get_logo_object_adapter()
    result = adapter.probe_login(
        username=body.username,
        password=body.password,
        firm_no=body.firm_no or "001",
        period=body.period or "01",
        progid=body.progid or None,
    )
    if not result.get("ok"):
        raise HTTPException(
            status_code=400,
            detail=result.get("error") or "Object Login basarisiz",
        )
    return result
