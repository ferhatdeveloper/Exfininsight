"""Resolve an installed SQL Server ODBC driver on this API host."""

from __future__ import annotations

PREFERRED_DRIVERS = (
    "ODBC Driver 18 for SQL Server",
    "ODBC Driver 17 for SQL Server",
    "ODBC Driver 13 for SQL Server",
    "SQL Server Native Client 11.0",
    "SQL Server",
)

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


def resolve_mssql_driver(requested: str | None = None) -> str:
    wanted = (requested or "").strip() or DEFAULT_DRIVER
    installed = installed_sql_drivers()
    if not installed:
        return wanted
    for name in installed:
        if name.lower() == wanted.lower():
            return name
    return installed[0]
