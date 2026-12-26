"""Resolve an installed SQL Server ODBC driver on this API host."""

from __future__ import annotations

MODERN_DRIVERS = (
    "ODBC Driver 18 for SQL Server",
    "ODBC Driver 17 for SQL Server",
    "ODBC Driver 13 for SQL Server",
)

# Windows ships legacy "SQL Server" (SQLSRV32). Do not treat it as sufficient.
LEGACY_DRIVERS = (
    "SQL Server Native Client 11.0",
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


def resolve_mssql_driver(requested: str | None = None) -> str:
    wanted = (requested or "").strip() or DEFAULT_DRIVER
    installed = installed_sql_drivers()
    if not installed:
        return wanted
    lower_map = {n.lower(): n for n in installed}
    if is_modern_driver(wanted) and wanted.lower() in lower_map:
        return lower_map[wanted.lower()]
    for modern in MODERN_DRIVERS:
        hit = lower_map.get(modern.lower())
        if hit:
            return hit
    if wanted.lower() in lower_map:
        return lower_map[wanted.lower()]
    return installed[0]


def odbc_extra_attrs(driver: str, *, encrypt: bool, trust: bool) -> str:
    if not is_modern_driver(driver):
        return ""
    encrypt_s = "yes" if encrypt else "no"
    trust_s = "yes" if trust else "no"
    return f"Encrypt={encrypt_s};TrustServerCertificate={trust_s};"
