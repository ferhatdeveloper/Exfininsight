"""LOGO MSSQL — birincil veri yolu (Logo Object gerekmez)."""

from __future__ import annotations

import asyncio
import logging
import re
from typing import Any, Optional

from app.cache import TtlCache
from app.config import Settings, get_settings
from app.rate_limit import ConcurrentLimiter

logger = logging.getLogger(__name__)

_FORBIDDEN = re.compile(
    r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|EXEC|EXECUTE|MERGE|GRANT|REVOKE)\b",
    re.IGNORECASE,
)


class MssqlError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


class MssqlClient:
    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self.limiter = ConcurrentLimiter(self.settings.max_concurrent_logo_calls)
        self.cache = TtlCache(self.settings.query_cache_ttl_sec)

    @property
    def configured(self) -> bool:
        return self.settings.mssql_configured

    def _conn_str(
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
        return self.settings.mssql_odbc_string(
            host=host,
            database=database,
            port=port,
            user=user,
            password=password,
            driver=driver,
            encrypt=encrypt,
            trust_server_certificate=trust_server_certificate,
        )

    def _validate_readonly(self, sql: str) -> None:
        cleaned = re.sub(r"--.*?$", "", sql, flags=re.MULTILINE)
        cleaned = re.sub(r"/\*.*?\*/", "", cleaned, flags=re.DOTALL)
        if ";" in cleaned.strip().rstrip(";"):
            raise MssqlError("Multiple statements are not allowed", status_code=400)
        if _FORBIDDEN.search(cleaned):
            raise MssqlError(
                "Only read-only SELECT/WITH queries are allowed",
                status_code=400,
            )
        if not re.search(r"^\s*(WITH|SELECT)\b", cleaned, re.IGNORECASE):
            raise MssqlError("Query must start with SELECT or WITH", status_code=400)

    def _execute_sync(
        self,
        sql: str,
        *,
        host: Optional[str] = None,
        database: Optional[str] = None,
        port: Optional[int] = None,
        user: Optional[str] = None,
        password: Optional[str] = None,
        driver: Optional[str] = None,
        encrypt: Optional[bool] = None,
        trust_server_certificate: Optional[bool] = None,
        max_rows: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        try:
            import pyodbc  # type: ignore
        except ImportError as e:
            raise MssqlError(
                "pyodbc not installed. pip install pyodbc (and ODBC Driver for SQL Server).",
                status_code=503,
            ) from e

        if not (host and database) and not self.configured:
            raise MssqlError(
                "MSSQL not configured for this firm "
                "(register via /api/v1/connections or set MSSQL_HOST/MSSQL_DATABASE)",
                status_code=503,
            )

        limit = max_rows or self.settings.mssql_max_rows
        # Never log password — only host/db for diagnostics
        logger.debug("MSSQL connect host=%s database=%s", host or self.settings.mssql_host, database or self.settings.mssql_database)
        conn_str = self._conn_str(
            host=host,
            database=database,
            port=port,
            user=user,
            password=password,
            driver=driver,
            encrypt=encrypt,
            trust_server_certificate=trust_server_certificate,
        )
        try:
            conn = pyodbc.connect(conn_str, timeout=self.settings.mssql_query_timeout_sec)
        except Exception as e:
            raise MssqlError(f"MSSQL connection failed: {e}", status_code=502) from e

        try:
            conn.timeout = self.settings.mssql_query_timeout_sec
            cur = conn.cursor()
            cur.execute(sql)
            if cur.description is None:
                return []
            columns = [col[0] for col in cur.description]
            rows: list[dict[str, Any]] = []
            for i, row in enumerate(cur.fetchall()):
                if i >= limit:
                    break
                item: dict[str, Any] = {}
                for col, val in zip(columns, row):
                    if hasattr(val, "isoformat"):
                        item[col] = val.isoformat()
                    elif isinstance(val, (bytes, bytearray)):
                        item[col] = val.hex()
                    else:
                        item[col] = val
                rows.append(item)
            return rows
        except MssqlError:
            raise
        except Exception as e:
            raise MssqlError(f"MSSQL query failed: {e}", status_code=400) from e
        finally:
            try:
                conn.close()
            except Exception:
                pass

    async def execute(
        self,
        sql: str,
        *,
        firm_no: Optional[str] = None,
        period: Optional[str] = None,
        host: Optional[str] = None,
        database: Optional[str] = None,
        port: Optional[int] = None,
        user: Optional[str] = None,
        password: Optional[str] = None,
        driver: Optional[str] = None,
        encrypt: Optional[bool] = None,
        trust_server_certificate: Optional[bool] = None,
        force_refresh: bool = False,
        cache_key: Optional[str] = None,
        readonly: bool = True,
    ) -> dict[str, Any]:
        sql = (sql or "").strip()
        if not sql:
            raise MssqlError("sql required", status_code=400)
        if readonly:
            self._validate_readonly(sql)

        key = cache_key or self.cache.make_key(
            "mssql", sql, firm_no, period, host, database, port, user
        )
        if not force_refresh:
            cached = self.cache.get(key)
            if cached is not None:
                out = dict(cached) if isinstance(cached, dict) else {
                    "status": "ok",
                    "data": cached,
                    "row_count": len(cached) if isinstance(cached, list) else 0,
                }
                out["source"] = "cache"
                return out

        async with self.limiter.slot():
            rows = await asyncio.to_thread(
                self._execute_sync,
                sql,
                host=host,
                database=database,
                port=port,
                user=user,
                password=password,
                driver=driver,
                encrypt=encrypt,
                trust_server_certificate=trust_server_certificate,
            )

        result = {
            "status": "ok",
            "data": rows,
            "row_count": len(rows),
            "source": "mssql",
            "firm_no": firm_no,
            "period": period,
        }
        self.cache.set(key, result)
        return result

    async def list_tables(
        self, schema: str = "dbo", **conn_kwargs: Any
    ) -> list[dict[str, Any]]:
        schema_safe = re.sub(r"[^A-Za-z0-9_]", "", schema) or "dbo"
        sql = f"""
        SELECT TABLE_SCHEMA AS [schema], TABLE_NAME AS [name], TABLE_TYPE AS [type]
        FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = '{schema_safe}'
        ORDER BY TABLE_NAME
        """
        result = await self.execute(
            sql, force_refresh=True, readonly=True, **conn_kwargs
        )
        return result["data"]

    async def list_columns(
        self,
        table: str,
        schema: str = "dbo",
        **conn_kwargs: Any,
    ) -> list[dict[str, Any]]:
        table_safe = re.sub(r"[^A-Za-z0-9_]", "", table)
        schema_safe = re.sub(r"[^A-Za-z0-9_]", "", schema) or "dbo"
        if not table_safe:
            raise MssqlError("table required", status_code=400)
        sql = f"""
        SELECT
          COLUMN_NAME AS [name],
          DATA_TYPE AS [type],
          CHARACTER_MAXIMUM_LENGTH AS [max_length],
          IS_NULLABLE AS [is_nullable],
          ORDINAL_POSITION AS [position]
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = '{schema_safe}' AND TABLE_NAME = '{table_safe}'
        ORDER BY ORDINAL_POSITION
        """
        result = await self.execute(
            sql, force_refresh=True, readonly=True, **conn_kwargs
        )
        return result["data"]

    async def list_logo_firms(self, **conn_kwargs: Any) -> list[dict[str, Any]]:
        """L_CAPIFIRM varsa okur; yoksa boş."""
        sql = """
        SELECT TOP 200
          NR AS logo_nr,
          NAME AS name,
          TITLE AS title
        FROM L_CAPIFIRM
        ORDER BY NR
        """
        try:
            result = await self.execute(
                sql, force_refresh=True, readonly=True, **conn_kwargs
            )
            return result["data"]
        except MssqlError as e:
            logger.warning("L_CAPIFIRM not available: %s", e)
            return []

    async def test_connection(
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
    ) -> dict[str, Any]:
        rows = await asyncio.to_thread(
            self._execute_sync,
            "SELECT 1 AS ok",
            host=host,
            database=database,
            port=port,
            user=user,
            password=password,
            driver=driver,
            encrypt=encrypt,
            trust_server_certificate=trust_server_certificate,
            max_rows=1,
        )
        return {"success": True, "data": rows, "host": host, "database": database}


_client: Optional[MssqlClient] = None


def get_mssql_client() -> MssqlClient:
    global _client
    if _client is None:
        _client = MssqlClient()
    return _client
