"""Şema / metadata — birincil MSSQL INFORMATION_SCHEMA; LOGO REST yedek."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from app.clients.logo_rest import LogoRestClient, LogoRestError, get_logo_client
from app.clients.mssql import MssqlClient, MssqlError, get_mssql_client
from app.middleware.auth import require_auth

router = APIRouter(prefix="/api/v1/schema", tags=["schema"])


@router.get("/tables")
async def schema_tables(
    schema: Optional[str] = Query(default="dbo"),
    mssql: MssqlClient = Depends(get_mssql_client),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    if mssql.configured:
        try:
            data = await mssql.list_tables(schema=schema or "dbo")
            return {"success": True, "schema": schema, "source": "mssql", "tables": data}
        except MssqlError as e:
            raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    try:
        data = await logo.metadata_tables(schema=schema)
        tables = data
        if isinstance(data, dict):
            tables = data.get("data") or data.get("tables") or data
        return {"success": True, "schema": schema, "source": "logo_rest", "tables": tables}
    except LogoRestError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e


@router.get("/columns")
async def schema_columns(
    table: Optional[str] = Query(default=None),
    schema: Optional[str] = Query(default="dbo"),
    mssql: MssqlClient = Depends(get_mssql_client),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    if not table:
        raise HTTPException(status_code=400, detail="table required")
    if mssql.configured:
        try:
            data = await mssql.list_columns(table=table, schema=schema or "dbo")
            return {
                "success": True,
                "table": table,
                "source": "mssql",
                "columns": data,
            }
        except MssqlError as e:
            raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    try:
        data = await logo.metadata_columns(table=table)
        columns = data
        if isinstance(data, dict):
            columns = data.get("data") or data.get("columns") or data
        return {
            "success": True,
            "table": table,
            "source": "logo_rest",
            "columns": columns,
        }
    except LogoRestError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e


@router.post("/refresh")
async def schema_refresh(
    mssql: MssqlClient = Depends(get_mssql_client),
    logo: LogoRestClient = Depends(get_logo_client),
    _: dict = Depends(require_auth),
):
    """Auth gateway schema refresh için tablo listesi üretir."""
    mssql.cache.clear()
    logo.clear_cache()
    if mssql.configured:
        try:
            tables = await mssql.list_tables(schema="dbo")
            return {
                "success": True,
                "source": "mssql",
                "message": "INFORMATION_SCHEMA refreshed",
                "data": tables,
            }
        except MssqlError as e:
            raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    try:
        tables = await logo.metadata_tables(schema="dbo")
        return {
            "success": True,
            "source": "logo_rest",
            "message": "Metadata cache cleared and tables refreshed",
            "data": tables,
        }
    except LogoRestError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e
