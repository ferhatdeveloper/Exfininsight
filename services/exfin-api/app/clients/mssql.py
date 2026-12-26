"""LOGO MSSQL — birincil veri yolu (Logo Object gerekmez)."""

from __future__ import annotations

import asyncio
import logging
import re
from typing import Any, Optional

from app.cache import build_query_cache
from app.config import Settings, get_settings
from app.rate_limit import ConcurrentLimiter
from app.sql_limits import extract_total_and_strip, prepare_query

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
        self.cache = build_query_cache(
            self.settings.query_cache_ttl_sec,
            getattr(self.settings, "redis_url", "") or "",
        )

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
    ) -> tuple[list[dict[str, Any]], bool]:
        """Returns (rows, truncated_by_fetch_cap)."""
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
        from app.clients.odbc_driver import connect_with_driver_fallback

        h = host or self.settings.mssql_host
        db = database or self.settings.mssql_database
        p = port if port is not None else self.settings.mssql_port
        uid = user if user is not None else self.settings.mssql_user
        pwd = password if password is not None else self.settings.mssql_password
        enc = self.settings.mssql_encrypt if encrypt is None else encrypt
        trust = (
            self.settings.mssql_trust_server_certificate
            if trust_server_certificate is None
            else trust_server_certificate
        )
        try:
            conn = connect_with_driver_fallback(
                pyodbc,
                host=h,
                port=int(p),
                database=db,
                user=uid,
                password=pwd,
                driver=driver or self.settings.mssql_driver,
                encrypt=bool(enc),
                trust=bool(trust),
                timeout=int(self.settings.mssql_query_timeout_sec),
            )
        except Exception as e:
            raise MssqlError(f"MSSQL connection failed: {e}", status_code=502) from e

        try:
            conn.timeout = self.settings.mssql_query_timeout_sec
            cur = conn.cursor()
            cur.execute(sql)
            if cur.description is None:
                return [], False
            columns = [col[0] for col in cur.description]
            rows: list[dict[str, Any]] = []
            truncated = False
            # fetchmany: bir fazla satır ile tavan aşıldı mı anla
            batch = cur.fetchmany(limit + 1)
            if len(batch) > limit:
                truncated = True
                batch = batch[:limit]
            for row in batch:
                item: dict[str, Any] = {}
                for col, val in zip(columns, row):
                    if hasattr(val, "isoformat"):
                        item[col] = val.isoformat()
                    elif isinstance(val, (bytes, bytearray)):
                        item[col] = val.hex()
                    else:
                        item[col] = val
                rows.append(item)
            return rows, truncated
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
        offset: int = 0,
        limit: Optional[int] = None,
        max_rows: Optional[int] = None,
        lift_sql_top: bool = True,
    ) -> dict[str, Any]:
        sql = (sql or "").strip()
        if not sql:
            raise MssqlError("sql required", status_code=400)
        if readonly:
            self._validate_readonly(sql)

        cap = int(max_rows or self.settings.mssql_max_rows)
        page_limit = int(limit) if limit is not None else None
        prepared_meta = (
            prepare_query(
                sql,
                max_rows=cap,
                offset=offset,
                limit=page_limit,
                want_total=True,
            )
            if lift_sql_top
            else {
                "sql": sql,
                "paging": page_limit is not None,
                "offset": max(0, int(offset)),
                "limit": page_limit,
                "max_rows": cap,
                "original_top": None,
            }
        )
        run_sql = str(prepared_meta["sql"])

        key = cache_key or self.cache.make_key(
            "mssql",
            run_sql,
            firm_no,
            period,
            host,
            database,
            port,
            user,
            prepared_meta.get("offset"),
            prepared_meta.get("limit"),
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

        fetch_cap = page_limit if page_limit is not None else cap
        async with self.limiter.slot():
            rows, truncated = await asyncio.to_thread(
                self._execute_sync,
                run_sql,
                host=host,
                database=database,
                port=port,
                user=user,
                password=password,
                driver=driver,
                encrypt=encrypt,
                trust_server_certificate=trust_server_certificate,
                max_rows=fetch_cap,
            )

        rows, total_from_sql = extract_total_and_strip(rows)
        row_count = len(rows)
        total_count = total_from_sql if total_from_sql is not None else (
            None if truncated else row_count
        )
        # Sayfada dolu geldiyse daha fazlası olabilir
        has_more = bool(
            (page_limit is not None and row_count >= page_limit)
            or truncated
            or (total_count is not None and (offset + row_count) < total_count)
        )
        # Sessiz kesme yok: truncated açık bayrak
        if truncated and total_count is None:
            # En azından "daha fazla var" sinyali
            total_count = offset + row_count  # alt sınır; has_more True

        result = {
            "status": "ok",
            "data": rows,
            "row_count": row_count,
            "total_count": total_count,
            "truncated": truncated,
            "has_more": has_more,
            "offset": int(prepared_meta.get("offset") or 0),
            "limit": page_limit,
            "original_top": prepared_meta.get("original_top"),
            "source": "mssql",
            "firm_no": firm_no,
            "period": period,
            "complete": not has_more and not truncated,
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

    @staticmethod
    def _bracket_ident(name: str) -> str:
        """SQL Server identifier → [name] (] escape)."""
        safe = (name or "").replace("]", "]]")
        return f"[{safe}]"

    @staticmethod
    def _logo_name_likely(db_name: str) -> bool:
        """Bilinen Logo / Tiger / GO veritabanı adı kalıpları."""
        n = (db_name or "").upper()
        if not n:
            return False
        if n in {"LOGO", "LOGODB", "TIGER", "TIGER3", "GO3", "GOPLUS", "WINGS"}:
            return True
        prefixes = (
            "LOGO",
            "LOGODB",
            "TIGER",
            "GO3",
            "GO_",
            "GOPLUS",
            "WINGS",
            "LG_",
            "L_",
        )
        return any(n.startswith(p) for p in prefixes)

    async def discover_databases(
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
        probe_logo: bool = True,
        max_probe: int = 40,
    ) -> list[dict[str, Any]]:
        """Kullanıcının erişebildiği user DB’leri (system hariç).

        Şifre dönülmez. Logo ipucu: ad kalıbı + (opsiyonel) L_CAPIFIRM / LG_ tabloları.
        """
        list_sql = """
        SELECT
          d.name AS database_name,
          d.database_id AS database_id,
          CONVERT(varchar(33), d.create_date, 126) AS create_date,
          d.state_desc AS state_desc,
          d.compatibility_level AS compatibility_level
        FROM sys.databases d
        WHERE d.state = 0
          AND HAS_DBACCESS(d.name) = 1
          AND d.name NOT IN (N'master', N'tempdb', N'model', N'msdb')
        ORDER BY d.name
        """
        result = await self.execute(
            list_sql,
            force_refresh=True,
            readonly=True,
            host=host,
            database=database,
            port=port,
            user=user,
            password=password,
            driver=driver,
            encrypt=encrypt,
            trust_server_certificate=trust_server_certificate,
        )
        rows = result.get("data") or []
        out: list[dict[str, Any]] = []
        probe_budget = max(0, int(max_probe))

        for row in rows:
            name = str(row.get("database_name") or "").strip()
            if not name:
                continue
            entry: dict[str, Any] = {
                "database": name,
                "database_id": row.get("database_id"),
                "create_date": row.get("create_date"),
                "state": row.get("state_desc") or "ONLINE",
                "logo_likely": self._logo_name_likely(name),
                "has_capifirm": False,
                "has_lg_tables": False,
                "firms": [],
                "firm_count": 0,
                "probe_error": None,
            }
            if probe_logo and probe_budget > 0:
                probe_budget -= 1
                br = self._bracket_ident(name)
                probe_sql = f"""
                SELECT
                  CASE WHEN EXISTS (
                    SELECT 1 FROM {br}.sys.tables t
                    INNER JOIN {br}.sys.schemas s ON s.schema_id = t.schema_id
                    WHERE s.name = N'dbo' AND t.name = N'L_CAPIFIRM'
                  ) THEN 1 ELSE 0 END AS has_capifirm,
                  CASE WHEN EXISTS (
                    SELECT 1 FROM {br}.sys.tables t
                    INNER JOIN {br}.sys.schemas s ON s.schema_id = t.schema_id
                    WHERE s.name = N'dbo' AND t.name LIKE N'LG[_]%'
                  ) THEN 1 ELSE 0 END AS has_lg_tables
                """
                try:
                    probe = await self.execute(
                        probe_sql,
                        force_refresh=True,
                        readonly=True,
                        host=host,
                        database=database,
                        port=port,
                        user=user,
                        password=password,
                        driver=driver,
                        encrypt=encrypt,
                        trust_server_certificate=trust_server_certificate,
                    )
                    prow = (probe.get("data") or [{}])[0]
                    has_capi = bool(int(prow.get("has_capifirm") or 0))
                    has_lg = bool(int(prow.get("has_lg_tables") or 0))
                    entry["has_capifirm"] = has_capi
                    entry["has_lg_tables"] = has_lg
                    if has_capi or has_lg:
                        entry["logo_likely"] = True
                    if has_capi:
                        firm_sql = f"""
                        SELECT TOP 50
                          NR AS logo_nr,
                          NAME AS name,
                          TITLE AS title
                        FROM {br}.dbo.L_CAPIFIRM
                        ORDER BY NR
                        """
                        try:
                            firms_res = await self.execute(
                                firm_sql,
                                force_refresh=True,
                                readonly=True,
                                host=host,
                                database=database,
                                port=port,
                                user=user,
                                password=password,
                                driver=driver,
                                encrypt=encrypt,
                                trust_server_certificate=trust_server_certificate,
                            )
                            firms = []
                            for f in firms_res.get("data") or []:
                                nr = f.get("logo_nr")
                                firms.append(
                                    {
                                        "logo_nr": int(nr) if nr is not None else None,
                                        "name": str(f.get("name") or ""),
                                        "title": str(f.get("title") or ""),
                                    }
                                )
                            entry["firms"] = firms
                            entry["firm_count"] = len(firms)
                        except MssqlError as fe:
                            entry["probe_error"] = f"L_CAPIFIRM: {fe}"
                except MssqlError as e:
                    entry["probe_error"] = str(e)
            out.append(entry)

        # Logo olasılığı yüksek olanlar üstte
        out.sort(
            key=lambda x: (
                0 if x.get("logo_likely") else 1,
                0 if x.get("has_capifirm") else 1,
                str(x.get("database") or "").upper(),
            )
        )
        return out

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
        rows, _truncated = await asyncio.to_thread(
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
