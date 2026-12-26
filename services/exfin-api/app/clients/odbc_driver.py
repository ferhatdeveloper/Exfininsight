"""Resolve an installed SQL Server ODBC driver on this API host."""

from __future__ import annotations

from typing import Any, Iterable

MODERN_DRIVERS = (
    "ODBC Driver 18 for SQL Server",
    "ODBC Driver 17 for SQL Server",
    "ODBC Driver 13 for SQL Server",
    "ODBC Driver 11 for SQL Server",
)

# Windows ships legacy "SQL Server" (SQLSRV32). Use it only as fallback.
LEGACY_DRIVERS = (
    "SQL Server Native Client 11.0",
    "SQL Server Native Client 10.0",
    "SQL Server",
)

PREFERRED_DRIVERS = MODERN_DRIVERS + LEGACY_DRIVERS

DEFAULT_DRIVER = "ODBC Driver 18 for SQL Server"


def installed_sql_drivers() -> list[str]:
    try:
        import pyodbc  # type: ignore
    except ImportError:
        return []
    try:
        names = [str(n) for n in pyodbc.drivers()]
    except Exception:
        return []
    found: list[str] = []
    lower_map = {n.lower(): n for n in names}
    for pref in PREFERRED_DRIVERS:
        hit = lower_map.get(pref.lower())
        if hit and hit not in found:
            found.append(hit)
    return found


def is_modern_driver(name: str | None) -> bool:
    n = (name or "").strip().lower()
    return any(n == d.lower() for d in MODERN_DRIVERS)


def supports_encrypt_attrs(name: str | None) -> bool:
    n = (name or "").strip()
    if not n:
        return False
    if n.lower() == "sql server":
        return False
    if is_modern_driver(n):
        return True
    return "native client" in n.lower()


def resolve_mssql_driver(requested: str | None = None) -> str:
    wanted = (requested or "").strip() or DEFAULT_DRIVER
    installed = installed_sql_drivers()
    if not installed:
        return wanted
    lower_map = {n.lower(): n for n in installed}
    if wanted.lower() in lower_map:
        return lower_map[wanted.lower()]
    for pref in PREFERRED_DRIVERS:
        hit = lower_map.get(pref.lower())
        if hit:
            return hit
    return installed[0]


def candidate_drivers(requested: str | None = None) -> list[str]:
    installed = installed_sql_drivers()
    out: list[str] = []

    def add(name: str | None) -> None:
        n = (name or "").strip()
        if n and n not in out:
            out.append(n)

    add(resolve_mssql_driver(requested))
    for name in installed:
        add(name)
    if not out:
        add((requested or "").strip() or DEFAULT_DRIVER)
    return out


def odbc_extra_attrs(driver: str, *, encrypt: bool, trust: bool) -> str:
    if not supports_encrypt_attrs(driver):
        return ""
    encrypt_s = "yes" if encrypt else "no"
    trust_s = "yes" if trust else "no"
    return f"Encrypt={encrypt_s};TrustServerCertificate={trust_s};"


def build_odbc_cs(
    *,
    driver: str,
    host: str,
    port: int,
    database: str,
    user: str,
    password: str,
    encrypt: bool,
    trust: bool,
) -> str:
    extra = odbc_extra_attrs(driver, encrypt=encrypt, trust=trust)
    return (
        f"DRIVER={{{driver}}};"
        f"SERVER={host},{port};"
        f"DATABASE={database};"
        f"UID={user};"
        f"PWD={password};"
        f"{extra}"
    )


def is_login_error(exc: BaseException) -> bool:
    text = str(exc).lower()
    return "28000" in text or "login failed" in text


def connect_with_driver_fallback(
    pyodbc: Any,
    *,
    host: str,
    port: int,
    database: str,
    user: str,
    password: str,
    driver: str | None,
    encrypt: bool,
    trust: bool,
    timeout: int,
) -> Any:
    last: Exception | None = None
    drivers: Iterable[str] = candidate_drivers(driver)
    for drv in drivers:
        cs = build_odbc_cs(
            driver=drv,
            host=host,
            port=int(port),
            database=database,
            user=user,
            password=password,
            encrypt=encrypt,
            trust=trust,
        )
        try:
            return pyodbc.connect(cs, timeout=timeout)
        except Exception as exc:  # noqa: BLE001 — try next installed driver
            last = exc
            if is_login_error(exc):
                raise
    if last is not None:
        raise last
    raise RuntimeError("SQL Server ODBC driver not found on this API host")
