"""Ayarlar: .env + isteğe bağlı config.yaml."""

from __future__ import annotations

import json
import os
import sys
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

import yaml
from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


def resolve_base_dir() -> Path:
    """Install / service root: EXFIN_API_HOME, else frozen EXE dir, else source tree."""
    env_home = (os.environ.get("EXFIN_API_HOME") or "").strip()
    if env_home:
        return Path(env_home).resolve()
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


# Geriye dönük alias
_resolve_base_dir = resolve_base_dir

_BASE_DIR = resolve_base_dir()
_CONFIG_YAML = _BASE_DIR / "config" / "config.yaml"
_ROOT_CONFIG_YAML = _BASE_DIR / "config.yaml"


def _load_yaml_defaults() -> dict[str, Any]:
    for path in (_CONFIG_YAML, _ROOT_CONFIG_YAML):
        if not path.is_file():
            continue
        try:
            with path.open("r", encoding="utf-8") as f:
                data = yaml.safe_load(f) or {}
            if isinstance(data, dict):
                return data
        except Exception:
            continue
    return {}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
        populate_by_name=True,
    )

    # Server — PORT / API_PORT / UVICORN_PORT (varsayılan 8000; ops’ta serbest)
    host: str = Field(
        default="0.0.0.0",
        validation_alias=AliasChoices("API_HOST", "HOST", "UVICORN_HOST"),
    )
    port: int = Field(
        default=8000,
        validation_alias=AliasChoices("API_PORT", "PORT", "UVICORN_PORT"),
    )
    log_level: str = "INFO"
    log_dir: str = str(_BASE_DIR / "logs")
    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"
    auth_required: bool = False
    rate_limit_per_minute: int = 120
    max_concurrent_logo_calls: int = 3
    query_cache_ttl_sec: int = 300
    # B2B / istemci katalog senkron aralığı (dk). 0 = yalnızca elle.
    data_sync_interval_minutes: int = Field(
        default=15,
        validation_alias=AliasChoices("DATA_SYNC_INTERVAL_MINUTES"),
    )
    # GitHub SQL havuzu periyodik senkron (dk). 0 = yalnızca açılış / elle.
    queries_github_sync_interval_minutes: int = Field(
        default=0,
        validation_alias=AliasChoices("QUERIES_GITHUB_SYNC_INTERVAL_MINUTES"),
    )
    # Redis query cache — boşsa bellek TTL. örn. redis://127.0.0.1:6379/0
    redis_url: str = Field(
        default="",
        validation_alias=AliasChoices("REDIS_URL", "EXFIN_REDIS_URL"),
    )
    # RabbitMQ — opsiyonel ağır iş kuyruğu (rapor job). Boşsa kapalı; Redis/SSE’yi değiştirmez.
    # örn. amqp://guest:guest@127.0.0.1:5672/
    rabbitmq_url: str = Field(
        default="",
        validation_alias=AliasChoices("RABBITMQ_URL", "EXFIN_RABBITMQ_URL", "AMQP_URL"),
    )
    rabbitmq_report_queue: str = Field(
        default="exfin.report.jobs",
        validation_alias=AliasChoices("RABBITMQ_REPORT_QUEUE", "EXFIN_RABBITMQ_REPORT_QUEUE"),
    )

    # Realtime: SSE + cache invalidation (no local ERP/SQLite mirror)
    realtime_heartbeat_sec: int = 15
    realtime_poller_enabled: bool = False
    realtime_poller_interval_sec: int = 60
    realtime_poller_max_concurrent: int = 1
    # Comma-separated pool query ids (empty = poller no-op even if enabled)
    realtime_poller_query_ids: str = ""
    # Comma-separated tenant codes (required when poller enabled; never scan all)
    realtime_poller_tenants: str = ""

    # JWT / API key (auth gateway ile aynı JWT_SECRET kullanılabilir)
    jwt_secret: str = "exfin-dev-jwt-secret-change-me-in-production-32chars"
    jwt_algorithm: str = "HS256"
    api_key: str = ""

    # Default firm / period
    default_firm_no: str = "001"
    default_period: str = "01"
    firm_no: str = "001"
    period: str = "01"
    tenant_firm_map: str = (
        '{"DEMO":{"firm_no":"001","period":"01"},'
        '"ACME":{"firm_no":"002","period":"01"}}'
    )

    # MSSQL (birincil yol — Logo Object / LOGO REST gerekmez)
    mssql_host: str = ""
    mssql_port: int = 1433
    mssql_database: str = ""
    mssql_user: str = ""
    mssql_password: str = ""
    mssql_driver: str = "ODBC Driver 18 for SQL Server"
    mssql_encrypt: bool = False
    mssql_trust_server_certificate: bool = True
    mssql_query_timeout_sec: int = 60
    # Güvenlik tavanı — sessiz TOP 5000 YOK; kesilirse truncated=true + total_count döner
    mssql_max_rows: int = 100000
    # Sayfalı çekimde varsayılan sayfa boyutu (istemci chunked fetch)
    mssql_page_size: int = 2000

    # Postgres (katalog + logo_connections multi-firma)
    postgres_url: str = ""
    database_url: str = ""  # alias for postgres_url

    # Per-tenant connection encryption / local store (Postgres yoksa)
    credentials_encryption_key: str = ""
    connections_store_path: str = ""  # default: data/firm_connections.json
    # true: kayıtlı bağlantı yoksa global MSSQL_* kullan (dev); prod'da false önerilir
    allow_env_connection_fallback: bool = True

    # Local query catalog fallback
    queries_dir: str = str(_BASE_DIR / "config" / "queries")
    companies_yaml: str = str(_BASE_DIR / "config" / "companies.yaml")

    # Ozel GitHub'dan pool_*.yaml senkron (token gizli; private repo OK)
    queries_github_token: str = Field(
        default="",
        validation_alias=AliasChoices(
            "QUERIES_GITHUB_TOKEN",
            "EXFIN_QUERIES_GITHUB_TOKEN",
            "GITHUB_TOKEN",
        ),
    )
    queries_github_owner: str = Field(
        default="ferhatdeveloper",
        validation_alias=AliasChoices("QUERIES_GITHUB_OWNER"),
    )
    queries_github_repo: str = Field(
        default="Exfininsight",
        validation_alias=AliasChoices("QUERIES_GITHUB_REPO"),
    )
    queries_github_path: str = Field(
        default="services/exfin-api/config/queries",
        validation_alias=AliasChoices("QUERIES_GITHUB_PATH"),
    )
    queries_github_ref: str = Field(
        default="main",
        validation_alias=AliasChoices("QUERIES_GITHUB_REF", "QUERIES_GITHUB_BRANCH"),
    )
    queries_github_sync_on_start: bool = Field(
        default=False,
        validation_alias=AliasChoices("QUERIES_GITHUB_SYNC_ON_START"),
    )

    # Optional LOGO REST upstream (nadiren; MSSQL tercih edilir)
    logo_rest_base_url: str = ""
    logo_rest_username: str = ""
    logo_rest_password: str = ""
    logo_rest_api_key: str = ""
    logo_rest_timeout_sec: float = 30.0

    # İlk kurulum tamamlandı mı? (UI setup wizard)
    setup_completed: bool = False
    # WinForms / Setup: bir kez kaydedilen firma
    tenant_code: str = Field(
        default="",
        validation_alias=AliasChoices("TENANT_CODE", "FIRM_CODE"),
    )
    tenant_name: str = Field(
        default="",
        validation_alias=AliasChoices("TENANT_NAME", "FIRM_NAME"),
    )
    # RetailEX merkez PostgREST (lisans / max_users / Server Code)
    merkez_rest_url: str = Field(
        default="https://api.retailex.app/merkez",
        validation_alias=AliasChoices("MERKEZ_REST_URL", "VITE_MERKEZ_REST_URL"),
    )
    merkez_license_enforced: bool = Field(
        default=True,
        validation_alias=AliasChoices("MERKEZ_LICENSE_ENFORCED"),
    )
    merkez_bridge_url: str = Field(
        default="https://retailex.app",
        validation_alias=AliasChoices("MERKEZ_BRIDGE_URL", "EXFIN_MERKEZ_BRIDGE_URL"),
    )
    merkez_register_token: str = Field(
        default="exfin-insight-register-v1",
        validation_alias=AliasChoices("MERKEZ_REGISTER_TOKEN"),
    )

    # Logo Object — varsayılan KAPALI (eski ENABLE_OBJECT_DESIGNER alias)
    logo_object_enabled: bool = Field(
        default=False,
        validation_alias=AliasChoices("LOGO_OBJECT_ENABLED", "ENABLE_OBJECT_DESIGNER"),
    )
    # Object ile ERP yazma (belge oluştur vb.) — varsayılan KAPALI; MSSQL DML açılmaz
    logo_object_write_enabled: bool = Field(
        default=False,
        validation_alias=AliasChoices("LOGO_OBJECT_WRITE_ENABLED"),
    )
    # Object COM ile okuma (get_table vb.) — varsayılan KAPALI; okuma MSSQL
    logo_object_read_via_object: bool = Field(
        default=False,
        validation_alias=AliasChoices("LOGO_OBJECT_READ_VIA_OBJECT"),
    )
    # Yazma eşzamanlılık: serialize | reject | queue (Rabbit opsiyonel)
    logo_object_idle_policy: str = Field(
        default="serialize",
        validation_alias=AliasChoices("LOGO_OBJECT_IDLE_POLICY"),
    )
    # Object tek seferde kaç yazma (varsayılan 1 — Object’i meşgul etmemek)
    logo_object_max_concurrent: int = Field(
        default=1,
        validation_alias=AliasChoices("LOGO_OBJECT_MAX_CONCURRENT"),
    )
    logo_object_write_queue: str = Field(
        default="exfin.object.writes",
        validation_alias=AliasChoices("LOGO_OBJECT_WRITE_QUEUE"),
    )
    logo_object_dll_path: str = Field(
        default="",
        validation_alias=AliasChoices("LOGO_OBJECT_DLL_PATH", "OBJECT_DLL_PATH"),
    )
    logo_object_exe_path: str = ""
    logo_object_progid: str = "UnityObjects.UnityApplication"
    logo_object_mode: str = Field(
        default="auto",
        validation_alias=AliasChoices("LOGO_OBJECT_MODE", "OBJECT_DESIGNER_MODE"),
    )  # auto | com | exe | stub | http
    logo_object_timeout_sec: float = 120.0
    # Object COM oturumu kaç saat ayakta kalsın (0 = süreyle kapatma)
    logo_object_session_hours: float = Field(
        default=6.0,
        validation_alias=AliasChoices("LOGO_OBJECT_SESSION_HOURS"),
    )
    # LObjects.exe bellek eşiği MB (0 = bellek kontrolü kapalı)
    logo_object_max_memory_mb: int = Field(
        default=1024,
        validation_alias=AliasChoices("LOGO_OBJECT_MAX_MEMORY_MB"),
    )
    logo_object_username: str = ""
    logo_object_password: str = ""
    logo_object_firm_no: str = "001"
    logo_object_period: str = "01"
    logo_object_http_url: str = Field(
        default="",
        validation_alias=AliasChoices("LOGO_OBJECT_HTTP_URL", "OBJECT_DESIGNER_HTTP_URL"),
    )
    logo_object_http_token: str = Field(
        default="",
        validation_alias=AliasChoices(
            "LOGO_OBJECT_HTTP_TOKEN", "OBJECT_DESIGNER_HTTP_TOKEN"
        ),
    )
    # Virgülle ayrılmış custom COM metod allowlist (boş = custom kapalı)
    logo_object_custom_methods: str = Field(
        default="",
        validation_alias=AliasChoices("LOGO_OBJECT_CUSTOM_METHODS"),
    )

    # Optional NL→SQL proxy
    auth_ai_url: str = "http://localhost:3001/ai/nl-to-sql"
    nl2sql_enabled: bool = True

    # Windows service metadata
    service_name: str = "ExfinApi"
    service_display_name: str = "EXFIN API"
    service_description: str = (
        "EXFIN API — LOGO MSSQL / opsiyonel Logo Object"
    )

    @field_validator("logo_object_dll_path", "logo_object_exe_path", mode="before")
    @classmethod
    def normalize_object_paths(cls, v: Any) -> Any:
        """Cift-escape .env path: C:\\\\LOGO → C:\\LOGO; UNC oneki restore."""
        if not isinstance(v, str):
            return v
        s = v.strip().replace("/", "\\")
        if not s:
            return ""
        while "\\\\" in s:
            s = s.replace("\\\\", "\\")
        if len(s) >= 2 and s[0] == "\\" and s[1] not in ("\\", ":"):
            s = "\\" + s
        return s

    @field_validator(
        "logo_rest_base_url",
        "postgres_url",
        "database_url",
        "auth_ai_url",
        "logo_object_http_url",
        mode="before",
    )
    @classmethod
    def strip_slash(cls, v: Any) -> Any:
        if isinstance(v, str):
            return v.rstrip("/")
        return v

    @property
    def api_host(self) -> str:
        return self.host

    @property
    def api_port(self) -> int:
        return self.port

    @property
    def cors_origin_list(self) -> list[str]:
        if not self.cors_origins or self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def realtime_poller_query_id_list(self) -> list[str]:
        raw = (self.realtime_poller_query_ids or "").strip()
        if not raw:
            return []
        return [p.strip() for p in raw.split(",") if p.strip()]

    @property
    def realtime_poller_tenant_list(self) -> list[str]:
        raw = (self.realtime_poller_tenants or "").strip()
        if not raw:
            return []
        return [p.strip().upper() for p in raw.split(",") if p.strip()]

    @property
    def logo_rest_configured(self) -> bool:
        return bool(self.logo_rest_base_url)

    @property
    def mssql_configured(self) -> bool:
        return bool(self.mssql_host and self.mssql_database)

    @property
    def pg_url(self) -> str:
        return self.postgres_url or self.database_url or ""

    def firm_map(self) -> dict[str, dict[str, str]]:
        raw = (self.tenant_firm_map or "").strip()
        if not raw:
            return {}
        try:
            data = json.loads(raw)
            if not isinstance(data, dict):
                return {}
            out: dict[str, dict[str, str]] = {}
            for code, cfg in data.items():
                if isinstance(cfg, dict):
                    out[str(code).upper()] = {
                        "firm_no": str(cfg.get("firm_no") or self.default_firm_no),
                        "period": str(cfg.get("period") or self.default_period),
                        "mssql_database": str(cfg.get("mssql_database") or ""),
                        "mssql_host": str(cfg.get("mssql_host") or ""),
                    }
            return out
        except json.JSONDecodeError:
            return {}

    def resolve_tenant(self, firm_code: Optional[str] = None) -> dict[str, str]:
        code = (firm_code or "").strip().upper()
        mapping = self.firm_map()
        if code and code in mapping:
            return {"firm_code": code, **mapping[code]}
        return {
            "firm_code": code or "DEFAULT",
            "firm_no": self.firm_no or self.default_firm_no,
            "period": self.period or self.default_period,
            "mssql_database": "",
            "mssql_host": "",
        }

    def mssql_odbc_string(
        self,
        *,
        host: Optional[str] = None,
        database: Optional[str] = None,
        port: Optional[int] = None,
        user: Optional[str] = None,
        password: Optional[str] = None,
        driver: Optional[str] = None,
        encrypt: Optional[bool] = None,
        trust_server_certificate: Optional[bool] = None,
    ) -> str:
        h = host or self.mssql_host
        db = database or self.mssql_database
        p = port if port is not None else self.mssql_port
        uid = user if user is not None else self.mssql_user
        pwd = password if password is not None else self.mssql_password
        from app.clients.odbc_driver import odbc_extra_attrs, resolve_mssql_driver

        drv = resolve_mssql_driver(driver or self.mssql_driver)
        enc = self.mssql_encrypt if encrypt is None else encrypt
        trust = (
            self.mssql_trust_server_certificate
            if trust_server_certificate is None
            else trust_server_certificate
        )
        extra = odbc_extra_attrs(drv, encrypt=enc, trust=trust)
        return (
            f"DRIVER={{{drv}}};"
            f"SERVER={h},{p};"
            f"DATABASE={db};"
            f"UID={uid};"
            f"PWD={pwd};"
            f"{extra}"
        )


@lru_cache
def get_settings() -> Settings:
    """Önce config.yaml varsayılanları (boş olmayan), sonra .env / ortam ezer."""
    yaml_defaults = _load_yaml_defaults()
    flat: dict[str, Any] = {}
    for key, val in yaml_defaults.items():
        if isinstance(val, dict) and key in {"mssql", "logo_object"}:
            prefix = "mssql_" if key == "mssql" else "logo_object_"
            for k2, v2 in val.items():
                if v2 is None or v2 == "":
                    continue
                flat[f"{prefix}{k2}"] = v2
        elif val is not None and val != "":
            flat[key] = val
    # Init kwargs pydantic-settings'te env'den ÖNCE gelir; bu yüzden
    # yalnızca dolu yaml alanları geçirilir — .env gerçek sırları taşır.
    return Settings(**flat) if flat else Settings()
