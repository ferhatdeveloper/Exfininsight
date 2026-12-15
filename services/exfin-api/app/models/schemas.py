"""Request/response modelleri — frontend + auth gateway uyumu."""

from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel, Field


class TenantContext(BaseModel):
    firm_code: str = "DEFAULT"
    firm_no: str = "001"
    period: str = "01"
    tenant_id: Optional[str] = None
    sub: Optional[str] = None
    connection_id: Optional[str] = None
    connection_source: Optional[str] = None  # store | postgres | local | env_fallback
    mssql_database: Optional[str] = None
    mssql_host: Optional[str] = None
    mssql_port: Optional[int] = None
    mssql_user: Optional[str] = None
    mssql_password: Optional[str] = None
    mssql_driver: Optional[str] = None
    mssql_encrypt: Optional[bool] = None
    mssql_trust_server_certificate: Optional[bool] = None
    logo_rest_base_url: Optional[str] = None
    logo_username: Optional[str] = None
    logo_password: Optional[str] = None
    logo_token: Optional[str] = None


class MssqlConnectionFields(BaseModel):
    host: str
    port: int = 1433
    database: str
    username: str = ""
    password: str = ""
    driver: str = "ODBC Driver 17 for SQL Server"
    encrypt: bool = False
    trust_server_certificate: bool = True
    options: Optional[dict[str, Any]] = None


class LogoCredentialFields(BaseModel):
    rest_base_url: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None
    token: Optional[str] = None
    firm_no: Optional[str] = None
    period: Optional[str] = None


class FirmConnectionCreate(BaseModel):
    """Per-tenant/firma bağlantı kaydı — MSSQL zorunlu; Logo opsiyonel."""

    tenant_code: str = Field(..., description="SaaS firma kodu (örn. DEMO, ACME)")
    name: Optional[str] = None
    firm_no: str = "001"
    period: str = "01"
    tenant_id: Optional[str] = None
    mssql: Optional[MssqlConnectionFields] = None
    # Flat aliases (mssql nest olmadan)
    mssql_host: Optional[str] = None
    mssql_port: Optional[int] = None
    mssql_database: Optional[str] = None
    mssql_user: Optional[str] = None
    mssql_password: Optional[str] = None
    mssql_driver: Optional[str] = None
    mssql_encrypt: Optional[bool] = None
    mssql_trust_server_certificate: Optional[bool] = None
    mssql_options: Optional[dict[str, Any]] = None
    logo: Optional[LogoCredentialFields] = None
    logo_rest_base_url: Optional[str] = None
    logo_username: Optional[str] = None
    logo_password: Optional[str] = None
    logo_token: Optional[str] = None
    is_active: bool = True
    is_default: bool = True

    def to_store_dict(self) -> dict[str, Any]:
        d = self.model_dump(exclude_none=True)
        return d


class FirmConnectionUpdate(BaseModel):
    name: Optional[str] = None
    firm_no: Optional[str] = None
    period: Optional[str] = None
    mssql: Optional[MssqlConnectionFields] = None
    mssql_host: Optional[str] = None
    mssql_port: Optional[int] = None
    mssql_database: Optional[str] = None
    mssql_user: Optional[str] = None
    mssql_password: Optional[str] = None
    mssql_driver: Optional[str] = None
    mssql_encrypt: Optional[bool] = None
    mssql_trust_server_certificate: Optional[bool] = None
    mssql_options: Optional[dict[str, Any]] = None
    logo: Optional[LogoCredentialFields] = None
    logo_rest_base_url: Optional[str] = None
    logo_username: Optional[str] = None
    logo_password: Optional[str] = None
    logo_token: Optional[str] = None
    is_active: Optional[bool] = None
    is_default: Optional[bool] = None

    def to_store_dict(self) -> dict[str, Any]:
        return self.model_dump(exclude_none=True)


class FirmConnectionTestRequest(BaseModel):
    """Kayıtlı bağlantı id veya inline MSSQL bilgileri ile test."""

    connection_id: Optional[str] = None
    tenant_code: Optional[str] = None
    mssql: Optional[MssqlConnectionFields] = None
    mssql_host: Optional[str] = None
    mssql_port: Optional[int] = None
    mssql_database: Optional[str] = None
    mssql_user: Optional[str] = None
    mssql_password: Optional[str] = None
    mssql_driver: Optional[str] = None
    mssql_encrypt: Optional[bool] = None
    mssql_trust_server_certificate: Optional[bool] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class Company(BaseModel):
    id: int
    logo_nr: int
    code: str
    name: str
    is_active: bool = True
    is_default: bool = False


class Period(BaseModel):
    id: int
    company_id: int
    logo_period_nr: int
    code: str
    name: str
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    is_active: bool = True
    is_default: bool = False


class DefaultCompanyPeriod(BaseModel):
    company_id: int
    logo_nr: int
    company_code: str
    company_name: str
    period_id: int
    logo_period_nr: int
    period_code: str
    period_name: str


class ExecuteRequest(BaseModel):
    query: Optional[str] = None
    sql: Optional[str] = None
    database_type: str = "MSSQLDatabase"
    firm_no: Optional[str] = None
    period: Optional[str] = None
    force_refresh: bool = False
    cache_key: Optional[str] = None

    def resolved_sql(self) -> str:
        return (self.query or self.sql or "").strip()


class ExecuteResponse(BaseModel):
    status: str = "ok"
    data: list[Any] = Field(default_factory=list)
    row_count: int = 0
    total_count: Optional[int] = None
    truncated: bool = False
    has_more: bool = False
    complete: bool = True
    source: str = "mssql"
    firm_no: Optional[str] = None
    period: Optional[str] = None


class ProxyRequest(BaseModel):
    method: str = "GET"
    path: str
    body: Optional[Any] = None
    headers: Optional[dict[str, str]] = None
    query: Optional[dict[str, Any]] = None


class LogoObjectRequest(BaseModel):
    operation: str = Field(
        default="execute_script",
        description="open_firm | execute_script | get_table | custom | ...",
    )
    firm_no: Optional[str] = None
    period: Optional[str] = None
    payload: Optional[dict[str, Any]] = None


class LogoObjectResponse(BaseModel):
    success: bool
    operation: str
    data: Optional[Any] = None
    message: str = ""
    enabled: bool = False


class DBConnectionIn(BaseModel):
    Name: str
    Type: str = "MSSQL"
    Server: str
    Port: int = 1433
    Database: str = ""
    Username: str = ""
    Password: str = ""


class NlToSqlRequest(BaseModel):
    query: str
    language: str = "tr"
    module: Optional[str] = None
    firm_no: Optional[str] = None
    save_to_pool: bool = False
    pool_name: Optional[str] = None
    pool_code: Optional[str] = None
    pool_category: str = "nl_saved"


class PoolSaveRequest(BaseModel):
    """NL→SQL veya elle SQL’i ortak query pool’a kaydet."""

    sql_template: str
    name: str
    code: Optional[str] = None
    id: Optional[str] = None
    category: str = "nl_saved"
    subcategory: Optional[str] = "nl_to_sql"
    description_tr: Optional[str] = None
    parameters: Optional[list[str]] = None


class QueryAggregateRequest(BaseModel):
    """Grid’den bağımsız SQL özet — COUNT + SUM(cols) tüm veri."""

    firm_no: Optional[str] = None
    period: Optional[str] = None
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    BaslangicTarihi: Optional[str] = None
    BitisTarihi: Optional[str] = None
    params: Optional[dict[str, Any]] = None
    sum_columns: list[str] = Field(default_factory=list)
    force_refresh: bool = False


class CatalogRunRequest(BaseModel):
    """Havuz sorgusu çalıştırma — yalnızca MSSQL; Object yok."""

    firm_no: Optional[str] = None
    period: Optional[str] = None
    date_from: Optional[str] = None
    date_to: Optional[str] = None
    BaslangicTarihi: Optional[str] = None
    BitisTarihi: Optional[str] = None
    params: Optional[dict[str, Any]] = None
    force_refresh: bool = False
    """Sayfalama — chunked fetch (offset + limit)."""
    offset: int = 0
    limit: Optional[int] = None


class CatalogRunResponse(BaseModel):
    status: str = "ok"
    query_id: str = ""
    code: str = ""
    name: str = ""
    data: list[Any] = Field(default_factory=list)
    row_count: int = 0
    """SQL COUNT OVER veya birleşik toplam; yoksa row_count."""
    total_count: Optional[int] = None
    truncated: bool = False
    has_more: bool = False
    complete: bool = True
    offset: int = 0
    limit: Optional[int] = None
    source: str = "mssql"
    firm_no: Optional[str] = None
    period: Optional[str] = None
    sql_rendered: Optional[str] = None
    runtime: str = "mssql_only"
    logo_object_used: bool = False


class GenerateQueryRequest(BaseModel):
    """
    Opsiyonel sorgu üretimi.
    LOGO_OBJECT_ENABLED=false → havuz şablonlarından sunucu tarafı üretim (Object yok).
    LOGO_OBJECT_ENABLED=true → nadir admin yolu; Object NewQuery/SQLClause stub.
    """

    intent: str = Field(..., description="Örn: cari bakiyeler, stok hareketleri")
    firm_no: Optional[str] = None
    period: Optional[str] = None
    category: Optional[str] = None
    catalog_code: Optional[str] = None
    use_object: bool = Field(
        default=False,
        description="true olsa bile LOGO_OBJECT_ENABLED=false ise Object çağrılmaz",
    )


class GenerateQueryResponse(BaseModel):
    success: bool = True
    sql: str = ""
    source: str = "catalog_template"  # catalog_template | logo_object | stub
    logo_object_used: bool = False
    matched_codes: list[str] = Field(default_factory=list)
    message: str = ""
    firm_no: Optional[str] = None
    period: Optional[str] = None


class ApiMessage(BaseModel):
    success: bool = True
    message: Optional[str] = None
    data: Optional[Any] = None
    error: Optional[str] = None
