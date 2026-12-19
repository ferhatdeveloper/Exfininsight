"""Tenant / firm çözümü: header + JWT + per-firma connection store.

Her istekte X-Tenant-Code / X-Firm-Code ile kayıtlı MSSQL (+ Logo) kimlik
bilgileri çözülür. Global .env yalnızca allow_env_connection_fallback ile
tek-tenant/dev yedektir — tek sabit firma zorunlu yolu değildir.
"""

from __future__ import annotations

from typing import Optional

from fastapi import Depends, Header, Request

from app.clients.connections import ConnectionStore, get_connection_store
from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.models.schemas import TenantContext


async def get_tenant(
    request: Request,
    identity: dict = Depends(require_auth),
    settings: Settings = Depends(get_settings),
    store: ConnectionStore = Depends(get_connection_store),
    x_tenant_code: Optional[str] = Header(default=None, alias="X-Tenant-Code"),
    x_firm_code: Optional[str] = Header(default=None, alias="X-Firm-Code"),
    x_firm_no: Optional[str] = Header(default=None, alias="X-Firm-No"),
    x_period: Optional[str] = Header(default=None, alias="X-Period"),
    x_connection_id: Optional[str] = Header(default=None, alias="X-Connection-Id"),
) -> TenantContext:
    claims = identity.get("claims") or {}
    firm_code = (
        x_tenant_code
        or x_firm_code
        or identity.get("firm_code")
        or claims.get("firm_code")
        or request.query_params.get("firm_code")
        or request.query_params.get("tenant_code")
        or ""
    )
    firm_code = str(firm_code).strip().upper() if firm_code else ""

    # Header / query firm_no & period before map defaults
    header_firm_no = (
        x_firm_no
        or request.query_params.get("firm_no")
        or identity.get("firm_no")
        or claims.get("firm_no")
    )
    header_period = x_period or request.query_params.get("period")
    header_connection_id = (
        x_connection_id
        or request.query_params.get("connection_id")
        or claims.get("connection_id")
        or identity.get("connection_id")
    )

    conn = await store.resolve(
        tenant_code=firm_code or None,
        firm_no=str(header_firm_no) if header_firm_no else None,
        period=str(header_period) if header_period else None,
        connection_id=str(header_connection_id) if header_connection_id else None,
        allow_env_fallback=settings.allow_env_connection_fallback,
    )

    mapped = settings.resolve_tenant(firm_code or None)

    if conn:
        firm_no = (
            str(header_firm_no)
            if header_firm_no
            else conn.firm_no or mapped.get("firm_no") or settings.default_firm_no
        )
        period = (
            str(header_period)
            if header_period
            else conn.period or mapped.get("period") or settings.default_period
        )
        return TenantContext(
            firm_code=conn.tenant_code or firm_code or mapped.get("firm_code") or "DEFAULT",
            firm_no=str(firm_no),
            period=str(period).zfill(2) if str(period).isdigit() else str(period),
            tenant_id=str(
                identity.get("tenant_id")
                or claims.get("tenant_id")
                or conn.tenant_id
                or ""
            )
            or None,
            sub=str(identity.get("sub") or "") or None,
            connection_id=conn.id if conn.id != "env-fallback" else None,
            connection_source=conn.source,
            mssql_host=conn.mssql_host or None,
            mssql_port=conn.mssql_port,
            mssql_database=conn.mssql_database or None,
            mssql_user=conn.mssql_user or None,
            mssql_password=conn.mssql_password or None,
            mssql_driver=conn.mssql_driver or None,
            mssql_encrypt=conn.mssql_encrypt,
            mssql_trust_server_certificate=conn.mssql_trust_server_certificate,
            logo_rest_base_url=conn.logo_rest_base_url or None,
            logo_username=conn.logo_username or None,
            logo_password=conn.logo_password or None,
            logo_token=conn.logo_token or None,
        )

    # No stored connection and no env fallback — still return firm context
    firm_no = (
        header_firm_no
        or mapped.get("firm_no")
        or settings.default_firm_no
    )
    period = header_period or mapped.get("period") or settings.default_period
    return TenantContext(
        firm_code=firm_code or mapped.get("firm_code") or "DEFAULT",
        firm_no=str(firm_no),
        period=str(period).zfill(2) if str(period).isdigit() else str(period),
        tenant_id=str(identity.get("tenant_id") or claims.get("tenant_id") or "")
        or None,
        sub=str(identity.get("sub") or "") or None,
        connection_source=None,
        mssql_database=mapped.get("mssql_database") or None,
        mssql_host=mapped.get("mssql_host") or None,
    )


def mssql_kwargs_from_tenant(tenant: TenantContext) -> dict:
    """Pass resolved per-firma MSSQL params into MssqlClient.execute."""
    kwargs: dict = {}
    if tenant.mssql_host:
        kwargs["host"] = tenant.mssql_host
    if tenant.mssql_database:
        kwargs["database"] = tenant.mssql_database
    if tenant.mssql_port is not None:
        kwargs["port"] = tenant.mssql_port
    if tenant.mssql_user is not None:
        kwargs["user"] = tenant.mssql_user
    if tenant.mssql_password is not None:
        kwargs["password"] = tenant.mssql_password
    if tenant.mssql_driver:
        kwargs["driver"] = tenant.mssql_driver
    if tenant.mssql_encrypt is not None:
        kwargs["encrypt"] = tenant.mssql_encrypt
    if tenant.mssql_trust_server_certificate is not None:
        kwargs["trust_server_certificate"] = tenant.mssql_trust_server_certificate
    return kwargs
