"""Per-tenant/firma connection store + request-time resolver.

Kaynak önceliği (resolve):
1) Postgres `logo_connections` (POSTGRES_URL / DATABASE_URL)
2) Yerel şifreli JSON (`data/firm_connections.json`)
3) Global .env MSSQL_* + TENANT_FIRM_MAP (yalnızca tek-tenant / dev fallback)

Şifreler Fernet ile saklanır; response/log'ta redacted.
"""

from __future__ import annotations

import json
import logging
import uuid
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from app.config import Settings, get_settings, resolve_base_dir
from app.security.crypto import decrypt_secret, encrypt_secret, redact_secrets

logger = logging.getLogger(__name__)

# Frozen EXE: kurulum kökü (Program Files\\...\\InsightAPI), _MEIPASS değil
_BASE = resolve_base_dir()
_LOCAL_STORE = _BASE / "data" / "firm_connections.json"


@dataclass
class FirmConnection:
    """Resolved credentials for one tenant/firma (in-memory; secrets present)."""

    id: str
    tenant_code: str
    name: str
    firm_no: str = "001"
    period: str = "01"
    tenant_id: Optional[str] = None
    # MSSQL
    mssql_host: str = ""
    mssql_port: int = 1433
    mssql_database: str = ""
    mssql_user: str = ""
    mssql_password: str = ""
    mssql_driver: str = "ODBC Driver 17 for SQL Server"
    mssql_encrypt: bool = False
    mssql_trust_server_certificate: bool = True
    mssql_options: dict[str, Any] = field(default_factory=dict)
    # Logo REST / Object (optional)
    logo_rest_base_url: str = ""
    logo_username: str = ""
    logo_password: str = ""
    logo_token: str = ""
    # Multi-API: şube EXFIN API tabanı (boş = bu süreç / yerel)
    api_base_url: str = ""
    is_active: bool = True
    is_default: bool = False
    last_test_at: Optional[str] = None
    last_test_status: Optional[str] = None
    source: str = "store"  # store | env_fallback

    @property
    def mssql_ready(self) -> bool:
        return bool(self.mssql_host and self.mssql_database)

    def public_dict(self) -> dict[str, Any]:
        d = asdict(self)
        return redact_secrets(d)


class ConnectionStoreError(Exception):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


class ConnectionStore:
    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()

    @property
    def _key(self) -> str:
        return (
            self.settings.credentials_encryption_key
            or self.settings.jwt_secret
            or "exfin-dev-credentials-key"
        )

    def _enc(self, value: Optional[str]) -> str:
        return encrypt_secret(value or "", self._key)

    def _dec(self, value: Optional[str]) -> str:
        try:
            return decrypt_secret(value or "", self._key)
        except Exception as e:
            logger.warning("credential decrypt failed (key mismatch?): %s", type(e).__name__)
            return ""

    # ---------- local JSON ----------

    def _local_path(self) -> Path:
        custom = (self.settings.connections_store_path or "").strip()
        return Path(custom) if custom else _LOCAL_STORE

    def _read_local(self) -> list[dict[str, Any]]:
        path = self._local_path()
        if not path.is_file():
            return []
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, list):
                return data
            if isinstance(data, dict) and isinstance(data.get("connections"), list):
                return data["connections"]
        except Exception as e:
            logger.warning("local connection store unreadable: %s", e)
        return []

    def _write_local(self, rows: list[dict[str, Any]]) -> None:
        path = self._local_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = {"version": 1, "updated_at": _utcnow(), "connections": rows}
        path.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    def _normalize_row(self, row: dict[str, Any]) -> dict[str, Any]:
        """Setup JSON üst seviye alanlarını mssql_options ile hizala."""
        out = dict(row)
        opts = _as_dict(out.get("mssql_options"))
        for key in ("integration_type", "language", "db_type", "description"):
            if key in out and out[key] not in (None, "") and key not in opts:
                opts[key] = out[key]
        if not opts.get("integration_type") and out.get("integration_type"):
            opts["integration_type"] = out["integration_type"]
        if not opts.get("description"):
            opts["description"] = str(out.get("name") or out.get("tenant_code") or "")
        if not opts.get("db_type"):
            opts["db_type"] = "SqlServer"
        if not opts.get("language"):
            opts["language"] = "Turkish"
        out["mssql_options"] = opts
        if not out.get("tenant_code") and out.get("name"):
            out["tenant_code"] = str(out["name"]).upper()
        return out

    def _row_to_conn(self, row: dict[str, Any], *, source: str = "store") -> FirmConnection:
        row = self._normalize_row(row)
        return FirmConnection(
            id=str(row.get("id") or ""),
            tenant_code=str(row.get("tenant_code") or "").upper(),
            name=str(row.get("name") or row.get("tenant_code") or "connection"),
            firm_no=str(row.get("firm_no") or "001"),
            period=_norm_period(row.get("period")),
            tenant_id=str(row["tenant_id"]) if row.get("tenant_id") else None,
            mssql_host=str(row.get("mssql_host") or ""),
            mssql_port=int(row.get("mssql_port") or 1433),
            mssql_database=str(row.get("mssql_database") or ""),
            mssql_user=str(row.get("mssql_user") or ""),
            mssql_password=self._dec(
                row.get("mssql_password_encrypted") or row.get("mssql_password")
            ),
            mssql_driver=str(
                row.get("mssql_driver") or "ODBC Driver 17 for SQL Server"
            ),
            mssql_encrypt=bool(row.get("mssql_encrypt", False)),
            mssql_trust_server_certificate=bool(
                row.get("mssql_trust_server_certificate", True)
            ),
            mssql_options=_as_dict(row.get("mssql_options")),
            logo_rest_base_url=str(
                row.get("logo_rest_base_url") or row.get("rest_base_url") or ""
            ),
            logo_username=str(
                row.get("logo_username") or row.get("username") or ""
            ),
            logo_password=self._dec(
                row.get("logo_password_encrypted")
                or row.get("password_encrypted")
                or row.get("logo_password")
            ),
            logo_token=self._dec(
                row.get("logo_token_encrypted")
                or row.get("api_key_encrypted")
                or row.get("logo_token")
            ),
            api_base_url=str(row.get("api_base_url") or "").strip().rstrip("/"),
            is_active=bool(row.get("is_active", True)),
            is_default=bool(row.get("is_default", False)),
            last_test_at=str(row["last_test_at"]) if row.get("last_test_at") else None,
            last_test_status=str(row["last_test_status"])
            if row.get("last_test_status")
            else None,
            source=source,
        )

    @staticmethod
    def _tenant_key(row: dict[str, Any]) -> str:
        code = str(row.get("tenant_code") or "").strip().upper()
        if code:
            return code
        return str(row.get("name") or "").strip().upper()

    async def _merged_store_rows(self) -> list[tuple[dict[str, Any], str]]:
        """Postgres + yerel firm_connections.json birleşik (tenant_code başına PG kazanır).

        Setup WinForms JSON yazar; katalog PG boş olsa bile listede görünmeli.
        """
        by_code: dict[str, tuple[dict[str, Any], str]] = {}
        for row in self._read_local():
            key = self._tenant_key(row)
            if key:
                by_code[key] = (row, "local")
        pg_rows = await self._pg_fetch_all()
        if pg_rows is not None:
            for row in pg_rows:
                key = self._tenant_key(row)
                if key:
                    by_code[key] = (row, "postgres")
        return [(r, src) for _, (r, src) in sorted(by_code.items(), key=lambda x: x[0])]

    def _payload_to_stored(
        self,
        body: dict[str, Any],
        *,
        existing: Optional[dict[str, Any]] = None,
    ) -> dict[str, Any]:
        existing = existing or {}
        code = str(
            body.get("tenant_code") or existing.get("tenant_code") or ""
        ).strip().upper()
        if not code:
            raise ConnectionStoreError("tenant_code required", 400)

        def keep_secret(new_key: str, enc_key: str, plain_keys: tuple[str, ...]) -> str:
            for pk in plain_keys:
                if pk in body and body[pk] not in (None, "", "***"):
                    return self._enc(str(body[pk]))
            if enc_key in body and body[enc_key]:
                return str(body[enc_key])
            # Mevcut encrypted veya Setup düz metin (mssql_password) koru
            prev_enc = existing.get(enc_key)
            if prev_enc:
                return str(prev_enc)
            for pk in plain_keys:
                prev = existing.get(pk)
                if prev not in (None, "", "***"):
                    return self._enc(str(prev))
            return ""

        mssql_host = body.get("mssql_host", existing.get("mssql_host") or "")
        mssql_database = body.get(
            "mssql_database", existing.get("mssql_database") or ""
        )
        if body.get("mssql") and isinstance(body["mssql"], dict):
            m = body["mssql"]
            mssql_host = m.get("host", mssql_host)
            mssql_database = m.get("database", mssql_database)
            body = {
                **body,
                "mssql_port": m.get("port", body.get("mssql_port")),
                "mssql_user": m.get("username") or m.get("user") or body.get("mssql_user"),
                "mssql_password": m.get("password", body.get("mssql_password")),
                "mssql_driver": m.get("driver", body.get("mssql_driver")),
                "mssql_encrypt": m.get("encrypt", body.get("mssql_encrypt")),
                "mssql_trust_server_certificate": m.get(
                    "trust_server_certificate",
                    body.get("mssql_trust_server_certificate"),
                ),
                "mssql_options": m.get("options", body.get("mssql_options")),
            }

        logo = body.get("logo") if isinstance(body.get("logo"), dict) else {}
        if logo:
            body = {
                **body,
                "logo_rest_base_url": logo.get(
                    "rest_base_url", body.get("logo_rest_base_url")
                ),
                "logo_username": logo.get("username", body.get("logo_username")),
                "logo_password": logo.get("password", body.get("logo_password")),
                "logo_token": logo.get("token", body.get("logo_token")),
                "firm_no": logo.get("firm_no", body.get("firm_no")),
                "period": logo.get("period", body.get("period")),
            }

        return {
            "id": str(existing.get("id") or body.get("id") or uuid.uuid4()),
            "tenant_code": code,
            "tenant_id": body.get("tenant_id", existing.get("tenant_id")),
            "name": str(body.get("name") or existing.get("name") or code),
            "firm_no": str(
                body.get("firm_no") or existing.get("firm_no") or "001"
            ),
            "period": _norm_period(
                body.get("period") if "period" in body else existing.get("period")
            ),
            "mssql_host": str(mssql_host or ""),
            "mssql_port": int(
                body.get("mssql_port")
                if body.get("mssql_port") is not None
                else existing.get("mssql_port") or 1433
            ),
            "mssql_database": str(mssql_database or ""),
            "mssql_user": str(
                body.get("mssql_user")
                if body.get("mssql_user") is not None
                else existing.get("mssql_user") or ""
            ),
            "mssql_password_encrypted": keep_secret(
                "mssql_password",
                "mssql_password_encrypted",
                ("mssql_password", "password"),
            ),
            "mssql_driver": str(
                body.get("mssql_driver")
                or existing.get("mssql_driver")
                or "ODBC Driver 17 for SQL Server"
            ),
            "mssql_encrypt": bool(
                body.get("mssql_encrypt")
                if body.get("mssql_encrypt") is not None
                else existing.get("mssql_encrypt", False)
            ),
            "mssql_trust_server_certificate": bool(
                body.get("mssql_trust_server_certificate")
                if body.get("mssql_trust_server_certificate") is not None
                else existing.get("mssql_trust_server_certificate", True)
            ),
            "mssql_options": _as_dict(
                body.get("mssql_options")
                if body.get("mssql_options") is not None
                else existing.get("mssql_options")
            ),
            "rest_base_url": str(
                body.get("logo_rest_base_url")
                or body.get("rest_base_url")
                or existing.get("rest_base_url")
                or existing.get("logo_rest_base_url")
                or ""
            ),
            "api_base_url": str(
                body.get("api_base_url")
                if body.get("api_base_url") is not None
                else existing.get("api_base_url")
                or ""
            )
            .strip()
            .rstrip("/"),
            "logo_username": str(
                body.get("logo_username")
                if body.get("logo_username") is not None
                else existing.get("logo_username")
                or existing.get("username")
                or ""
            ),
            "logo_password_encrypted": keep_secret(
                "logo_password",
                "logo_password_encrypted",
                ("logo_password",),
            ),
            "logo_token_encrypted": keep_secret(
                "logo_token",
                "logo_token_encrypted",
                ("logo_token", "api_key"),
            ),
            "username": str(
                body.get("logo_username")
                if body.get("logo_username") is not None
                else existing.get("username") or ""
            ),
            "password_encrypted": keep_secret(
                "logo_password",
                "password_encrypted",
                ("logo_password",),
            ),
            "api_key_encrypted": keep_secret(
                "logo_token",
                "api_key_encrypted",
                ("logo_token", "api_key"),
            ),
            "is_active": bool(
                body.get("is_active")
                if body.get("is_active") is not None
                else existing.get("is_active", True)
            ),
            "is_default": bool(
                body.get("is_default")
                if body.get("is_default") is not None
                else existing.get("is_default", False)
            ),
            "updated_at": _utcnow(),
            "created_at": existing.get("created_at") or _utcnow(),
            "last_test_at": existing.get("last_test_at"),
            "last_test_status": existing.get("last_test_status"),
        }

    # ---------- Postgres ----------

    async def _pg_available(self) -> bool:
        return bool(self.settings.pg_url)

    async def _pg_fetch_all(self) -> Optional[list[dict[str, Any]]]:
        url = self.settings.pg_url
        if not url:
            return None
        try:
            import asyncpg  # type: ignore
        except ImportError:
            return None
        try:
            conn = await asyncpg.connect(url)
            try:
                # Prefer extended columns; tolerate older schema
                rows = await conn.fetch(
                    """
                    SELECT *
                    FROM logo_connections
                    ORDER BY lower(coalesce(tenant_code, name)), created_at
                    """
                )
                out: list[dict[str, Any]] = []
                for r in rows:
                    d = dict(r)
                    for k, v in list(d.items()):
                        if hasattr(v, "isoformat"):
                            d[k] = v.isoformat()
                        elif isinstance(v, uuid.UUID):
                            d[k] = str(v)
                    # Normalize aliases
                    if not d.get("tenant_code") and d.get("name"):
                        d["tenant_code"] = str(d.get("name") or "").upper()
                    if not d.get("logo_rest_base_url") and d.get("rest_base_url"):
                        d["logo_rest_base_url"] = d["rest_base_url"]
                    out.append(d)
                return out
            finally:
                await conn.close()
        except Exception as e:
            logger.warning("Postgres logo_connections unavailable: %s", e)
            return None

    async def _pg_upsert(self, stored: dict[str, Any]) -> dict[str, Any]:
        url = self.settings.pg_url
        if not url:
            raise ConnectionStoreError("POSTGRES_URL not set", 503)
        import asyncpg  # type: ignore

        conn = await asyncpg.connect(url)
        try:
            # Resolve tenant_id from tenants.code when possible
            tenant_id = stored.get("tenant_id")
            if not tenant_id:
                try:
                    tid = await conn.fetchval(
                        "SELECT id FROM tenants WHERE lower(code) = lower($1)",
                        stored["tenant_code"],
                    )
                    if tid:
                        tenant_id = str(tid)
                        stored["tenant_id"] = tenant_id
                except Exception:
                    pass
            # SaaS migration requires NOT NULL tenant_id — last-resort demo UUID
            if not tenant_id:
                tenant_id = "10000000-0000-0000-0000-000000000001"
                stored["tenant_id"] = tenant_id

            # Deactivate other active rows for same tenant_code if this is active
            if stored.get("is_active"):
                await conn.execute(
                    """
                    UPDATE logo_connections
                    SET is_active = false, updated_at = NOW()
                    WHERE lower(tenant_code) = lower($1)
                      AND id::text <> $2
                    """,
                    stored["tenant_code"],
                    str(stored["id"]),
                )

            row = await conn.fetchrow(
                """
                INSERT INTO logo_connections (
                  id, tenant_id, tenant_code, name, rest_base_url, api_base_url,
                  firm_no, period,
                  mssql_host, mssql_port, mssql_database, mssql_user,
                  mssql_password_encrypted, mssql_driver, mssql_encrypt,
                  mssql_trust_server_certificate, mssql_options,
                  logo_username, logo_password_encrypted, logo_token_encrypted,
                  username, password_encrypted, api_key_encrypted,
                  is_active, is_default, updated_at
                ) VALUES (
                  $1::uuid, $2::uuid, $3, $4, $5, $6,
                  $7, $8,
                  $9, $10, $11, $12,
                  $13, $14, $15,
                  $16, $17::jsonb,
                  $18, $19, $20,
                  $21, $22, $23,
                  $24, $25, NOW()
                )
                ON CONFLICT (id) DO UPDATE SET
                  tenant_id = COALESCE(EXCLUDED.tenant_id, logo_connections.tenant_id),
                  tenant_code = EXCLUDED.tenant_code,
                  name = EXCLUDED.name,
                  rest_base_url = EXCLUDED.rest_base_url,
                  api_base_url = EXCLUDED.api_base_url,
                  firm_no = EXCLUDED.firm_no,
                  period = EXCLUDED.period,
                  mssql_host = EXCLUDED.mssql_host,
                  mssql_port = EXCLUDED.mssql_port,
                  mssql_database = EXCLUDED.mssql_database,
                  mssql_user = EXCLUDED.mssql_user,
                  mssql_password_encrypted = CASE
                    WHEN EXCLUDED.mssql_password_encrypted = '' THEN logo_connections.mssql_password_encrypted
                    ELSE EXCLUDED.mssql_password_encrypted END,
                  mssql_driver = EXCLUDED.mssql_driver,
                  mssql_encrypt = EXCLUDED.mssql_encrypt,
                  mssql_trust_server_certificate = EXCLUDED.mssql_trust_server_certificate,
                  mssql_options = EXCLUDED.mssql_options,
                  logo_username = EXCLUDED.logo_username,
                  logo_password_encrypted = CASE
                    WHEN EXCLUDED.logo_password_encrypted = '' THEN logo_connections.logo_password_encrypted
                    ELSE EXCLUDED.logo_password_encrypted END,
                  logo_token_encrypted = CASE
                    WHEN EXCLUDED.logo_token_encrypted = '' THEN logo_connections.logo_token_encrypted
                    ELSE EXCLUDED.logo_token_encrypted END,
                  username = EXCLUDED.username,
                  password_encrypted = CASE
                    WHEN EXCLUDED.password_encrypted = '' THEN logo_connections.password_encrypted
                    ELSE EXCLUDED.password_encrypted END,
                  api_key_encrypted = CASE
                    WHEN EXCLUDED.api_key_encrypted = '' THEN logo_connections.api_key_encrypted
                    ELSE EXCLUDED.api_key_encrypted END,
                  is_active = EXCLUDED.is_active,
                  is_default = EXCLUDED.is_default,
                  updated_at = NOW()
                RETURNING *
                """,
                stored["id"],
                tenant_id,
                stored["tenant_code"],
                stored["name"],
                stored.get("rest_base_url") or "",
                stored.get("api_base_url") or "",
                stored["firm_no"],
                stored["period"],
                stored.get("mssql_host") or None,
                stored.get("mssql_port") or 1433,
                stored.get("mssql_database") or None,
                stored.get("mssql_user") or None,
                stored.get("mssql_password_encrypted") or "",
                stored.get("mssql_driver"),
                stored.get("mssql_encrypt", False),
                stored.get("mssql_trust_server_certificate", True),
                json.dumps(stored.get("mssql_options") or {}),
                stored.get("logo_username") or None,
                stored.get("logo_password_encrypted") or "",
                stored.get("logo_token_encrypted") or "",
                stored.get("username") or None,
                stored.get("password_encrypted") or "",
                stored.get("api_key_encrypted") or "",
                stored.get("is_active", True),
                stored.get("is_default", False),
            )
            d = dict(row)
            for k, v in list(d.items()):
                if hasattr(v, "isoformat"):
                    d[k] = v.isoformat()
                elif isinstance(v, uuid.UUID):
                    d[k] = str(v)
            return d
        finally:
            await conn.close()

    async def _pg_delete(self, connection_id: str) -> bool:
        url = self.settings.pg_url
        if not url:
            return False
        import asyncpg  # type: ignore

        conn = await asyncpg.connect(url)
        try:
            result = await conn.execute(
                "DELETE FROM logo_connections WHERE id = $1::uuid",
                connection_id,
            )
            return result.endswith("1")
        finally:
            await conn.close()

    async def _pg_mark_test(
        self, connection_id: str, status: str
    ) -> None:
        url = self.settings.pg_url
        if not url:
            return
        try:
            import asyncpg  # type: ignore

            conn = await asyncpg.connect(url)
            try:
                await conn.execute(
                    """
                    UPDATE logo_connections
                    SET last_test_at = NOW(), last_test_status = $2, updated_at = NOW()
                    WHERE id = $1::uuid
                    """,
                    connection_id,
                    status,
                )
            finally:
                await conn.close()
        except Exception as e:
            logger.debug("mark test status skipped: %s", e)

    # ---------- public API ----------

    async def list_connections(
        self, *, include_inactive: bool = False
    ) -> list[FirmConnection]:
        out: list[FirmConnection] = []
        for row, source in await self._merged_store_rows():
            if not include_inactive and not bool(row.get("is_active", True)):
                continue
            out.append(self._row_to_conn(row, source=source))

        # Setup tek-tenant: store boşsa .env MSSQL (maskeli public_dict)
        if not out and getattr(self.settings, "allow_env_connection_fallback", True):
            fb = self.env_fallback()
            if fb:
                out.append(fb)
        return out

    async def get_by_id(self, connection_id: str) -> Optional[FirmConnection]:
        cid = str(connection_id or "").strip()
        if not cid:
            return None
        if cid == "env-fallback":
            return self.env_fallback()
        for c in await self.list_connections(include_inactive=True):
            if c.id == cid:
                return c
        return None

    async def get_by_tenant_code(
        self, tenant_code: str, *, include_inactive: bool = False
    ) -> Optional[FirmConnection]:
        code = (tenant_code or "").strip().upper()
        if not code:
            return None
        for c in await self.list_connections(include_inactive=include_inactive):
            if c.tenant_code == code:
                return c
        return None

    async def upsert(self, body: dict[str, Any]) -> FirmConnection:
        code = str(body.get("tenant_code") or "").strip().upper()
        existing_row: Optional[dict[str, Any]] = None

        # Mevcut satırı PG veya yerel JSON'dan bul (şifre koruması için)
        for r, _src in await self._merged_store_rows():
            rid = str(r.get("id") or "")
            rcode = self._tenant_key(r)
            if body.get("id") and rid == str(body["id"]):
                existing_row = r
                break
            if code and rcode == code:
                existing_row = r
                break

        stored = self._payload_to_stored(body, existing=existing_row)
        if not stored.get("mssql_host") or not stored.get("mssql_database"):
            raise ConnectionStoreError(
                "mssql_host and mssql_database are required", 400
            )

        pg_rows = await self._pg_fetch_all()
        if pg_rows is not None:
            saved = await self._pg_upsert(stored)
            # Yerel Setup dosyasını da senkron tut (tek kaynak hissi)
            self._upsert_local_row(stored)
            logger.info(
                "connection upserted tenant_code=%s id=%s source=postgres",
                stored["tenant_code"],
                stored["id"],
            )
            return self._row_to_conn(saved, source="postgres")

        self._upsert_local_row(stored)
        logger.info(
            "connection upserted tenant_code=%s id=%s source=local",
            stored["tenant_code"],
            stored["id"],
        )
        return self._row_to_conn(stored, source="local")

    def _upsert_local_row(self, stored: dict[str, Any]) -> None:
        rows = self._read_local()
        new_rows = [
            r
            for r in rows
            if str(r.get("id")) != stored["id"]
            and self._tenant_key(r) != stored["tenant_code"]
        ]
        if stored.get("is_active"):
            for r in new_rows:
                if self._tenant_key(r) == stored["tenant_code"]:
                    r["is_active"] = False
        # Setup WinForms `mssql_password` (düz) okur; encrypted ile birlikte yaz
        local_row = dict(stored)
        enc = str(local_row.get("mssql_password_encrypted") or "")
        if enc and not local_row.get("mssql_password"):
            local_row["mssql_password"] = self._dec(enc)
        logo_enc = str(local_row.get("logo_password_encrypted") or "")
        if logo_enc and not local_row.get("logo_password"):
            local_row["logo_password"] = self._dec(logo_enc)
        new_rows.append(local_row)
        self._write_local(new_rows)

    async def delete(self, connection_id: str) -> bool:
        deleted = False
        if await self._pg_available() and await self._pg_fetch_all() is not None:
            deleted = await self._pg_delete(connection_id)
        rows = self._read_local()
        new_rows = [r for r in rows if str(r.get("id")) != connection_id]
        if len(new_rows) != len(rows):
            self._write_local(new_rows)
            deleted = True
        return deleted

    async def mark_test(self, connection_id: str, ok: bool) -> None:
        status = "ok" if ok else "fail"
        if await self._pg_available():
            await self._pg_mark_test(connection_id, status)
        rows = self._read_local()
        changed = False
        for r in rows:
            if str(r.get("id")) == connection_id:
                r["last_test_at"] = _utcnow()
                r["last_test_status"] = status
                changed = True
        if changed:
            self._write_local(rows)

    def env_fallback(
        self,
        *,
        tenant_code: Optional[str] = None,
        firm_no: Optional[str] = None,
        period: Optional[str] = None,
    ) -> Optional[FirmConnection]:
        """Single-tenant / dev: global MSSQL_* (+ optional TENANT_FIRM_MAP)."""
        s = self.settings
        mapped = s.resolve_tenant(tenant_code)
        host = mapped.get("mssql_host") or s.mssql_host
        database = mapped.get("mssql_database") or s.mssql_database
        if not (host and database):
            return None
        return FirmConnection(
            id="env-fallback",
            tenant_code=(tenant_code or mapped.get("firm_code") or "DEFAULT").upper(),
            name="env-fallback",
            firm_no=str(
                firm_no or mapped.get("firm_no") or s.default_firm_no or "001"
            ),
            period=_norm_period(
                period or mapped.get("period") or s.default_period
            ),
            mssql_host=host,
            mssql_port=s.mssql_port,
            mssql_database=database,
            mssql_user=s.mssql_user,
            mssql_password=s.mssql_password,
            mssql_driver=s.mssql_driver,
            mssql_encrypt=s.mssql_encrypt,
            mssql_trust_server_certificate=s.mssql_trust_server_certificate,
            logo_rest_base_url=s.logo_rest_base_url,
            logo_username=s.logo_rest_username or s.logo_object_username,
            logo_password=s.logo_rest_password or s.logo_object_password,
            logo_token=s.logo_rest_api_key or s.logo_object_http_token,
            is_active=True,
            is_default=True,
            source="env_fallback",
        )

    async def resolve(
        self,
        *,
        tenant_code: Optional[str] = None,
        firm_no: Optional[str] = None,
        period: Optional[str] = None,
        connection_id: Optional[str] = None,
        allow_env_fallback: bool = True,
    ) -> Optional[FirmConnection]:
        code = (tenant_code or "").strip().upper()
        cid = str(connection_id or "").strip()

        # connection_id öncelikli — yanlış default / başka tenant sızmasın
        if cid:
            by_id = await self.get_by_id(cid)
            if by_id and by_id.mssql_ready:
                if code and by_id.tenant_code and by_id.tenant_code.upper() != code:
                    return None
                if firm_no:
                    by_id.firm_no = str(firm_no)
                if period:
                    by_id.period = _norm_period(period)
                return by_id

        if code:
            found = await self.get_by_tenant_code(code)
            if found and found.mssql_ready:
                if firm_no:
                    found.firm_no = str(firm_no)
                if period:
                    found.period = _norm_period(period)
                return found

        if allow_env_fallback:
            return self.env_fallback(
                tenant_code=code or None,
                firm_no=firm_no,
                period=period,
            )
        return None


def _utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()


def _norm_period(value: Any) -> str:
    if value is None or value == "":
        return "01"
    s = str(value)
    return s.zfill(2) if s.isdigit() else s


def _as_dict(value: Any) -> dict[str, Any]:
    if isinstance(value, dict):
        return value
    if isinstance(value, str) and value.strip():
        try:
            parsed = json.loads(value)
            return parsed if isinstance(parsed, dict) else {}
        except json.JSONDecodeError:
            return {}
    return {}


_store: Optional[ConnectionStore] = None


def get_connection_store() -> ConnectionStore:
    global _store
    if _store is None:
        _store = ConnectionStore()
    return _store
