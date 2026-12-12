"""Şirket / dönem — config YAML veya L_CAPIFIRM."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from app.clients.catalog import CatalogService, get_catalog
from app.clients.mssql import MssqlClient, MssqlError, get_mssql_client
from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant, mssql_kwargs_from_tenant
from app.models.schemas import Company, DefaultCompanyPeriod, Period, TenantContext

router = APIRouter(prefix="/api/v1/companies", tags=["companies"])

_state: dict[str, Any] = {"default_company_id": 1, "default_period_id": 1}


def _companies_from_config(settings: Settings, catalog: CatalogService) -> list[Company]:
    rows = catalog.load_companies_yaml()
    if rows:
        out: list[Company] = []
        for i, row in enumerate(rows, start=1):
            logo_nr = int(row.get("logo_nr") or row.get("nr") or i)
            out.append(
                Company(
                    id=int(row.get("id") or i),
                    logo_nr=logo_nr,
                    code=str(row.get("code") or f"{logo_nr:03d}"),
                    name=str(row.get("name") or f"Firma {logo_nr}"),
                    is_active=bool(row.get("is_active", True)),
                    is_default=bool(row.get("is_default", i == 1)),
                )
            )
        return out

    # Tek firma: env default
    nr = int(settings.default_firm_no) if str(settings.default_firm_no).isdigit() else 1
    return [
        Company(
            id=1,
            logo_nr=nr,
            code=f"{nr:03d}",
            name=f"LOGO Firma {nr:03d}",
            is_active=True,
            is_default=True,
        )
    ]


def _periods_for(company: Company, settings: Settings) -> list[Period]:
    per = int(settings.default_period) if str(settings.default_period).isdigit() else 1
    return [
        Period(
            id=company.id * 100 + per,
            company_id=company.id,
            logo_period_nr=per,
            code=f"{per:02d}",
            name=f"Dönem {per:02d}",
            is_active=True,
            is_default=True,
        )
    ]


@router.get("/companies", response_model=list[Company])
async def list_companies(
    settings: Settings = Depends(get_settings),
    catalog: CatalogService = Depends(get_catalog),
    mssql: MssqlClient = Depends(get_mssql_client),
    tenant: TenantContext = Depends(get_tenant),
    _: dict = Depends(require_auth),
):
    companies = _companies_from_config(settings, catalog)
    conn_kwargs = mssql_kwargs_from_tenant(tenant)
    if (mssql.configured or conn_kwargs.get("host")) and len(companies) <= 1:
        try:
            firms = await mssql.list_logo_firms(**conn_kwargs)
            if firms:
                companies = []
                for i, f in enumerate(firms, start=1):
                    nr = int(f.get("logo_nr") or i)
                    companies.append(
                        Company(
                            id=i,
                            logo_nr=nr,
                            code=f"{nr:03d}",
                            name=str(f.get("name") or f.get("title") or f"Firma {nr}"),
                            is_active=True,
                            is_default=i == 1,
                        )
                    )
        except MssqlError:
            pass
    return companies


@router.get("/companies/{company_id}/periods", response_model=list[Period])
async def list_periods(
    company_id: int,
    settings: Settings = Depends(get_settings),
    catalog: CatalogService = Depends(get_catalog),
    _: dict = Depends(require_auth),
):
    companies = _companies_from_config(settings, catalog)
    company = next((c for c in companies if c.id == company_id), None)
    if not company:
        # Fallback synthetic
        company = Company(
            id=company_id,
            logo_nr=company_id,
            code=f"{company_id:03d}",
            name=f"Firma {company_id}",
        )
    return _periods_for(company, settings)


@router.get("/default")
async def default_company_period(
    settings: Settings = Depends(get_settings),
    catalog: CatalogService = Depends(get_catalog),
    _: dict = Depends(require_auth),
):
    companies = _companies_from_config(settings, catalog)
    company = next((c for c in companies if c.is_default), companies[0])
    periods = _periods_for(company, settings)
    period = next((p for p in periods if p.is_default), periods[0])
    data = DefaultCompanyPeriod(
        company_id=company.id,
        logo_nr=company.logo_nr,
        company_code=company.code,
        company_name=company.name,
        period_id=period.id,
        logo_period_nr=period.logo_period_nr,
        period_code=period.code,
        period_name=period.name,
    )
    return {"success": True, "data": data}


@router.post("/companies/{company_id}/set-default")
async def set_default_company(company_id: int, _: dict = Depends(require_auth)):
    _state["default_company_id"] = company_id
    return {"success": True, "company_id": company_id}


@router.post("/periods/{period_id}/set-default")
async def set_default_period(period_id: int, _: dict = Depends(require_auth)):
    _state["default_period_id"] = period_id
    return {"success": True, "period_id": period_id}


@router.post("/sync/from-logo")
async def sync_from_logo(
    mssql: MssqlClient = Depends(get_mssql_client),
    tenant: TenantContext = Depends(get_tenant),
    _: dict = Depends(require_auth),
):
    conn_kwargs = mssql_kwargs_from_tenant(tenant)
    if not mssql.configured and not (conn_kwargs.get("host") and conn_kwargs.get("database")):
        raise HTTPException(
            status_code=503,
            detail="MSSQL not configured for this firm (POST /api/v1/connections)",
        )
    try:
        firms = await mssql.list_logo_firms(**conn_kwargs)
        return {"success": True, "count": len(firms), "data": firms}
    except MssqlError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e
