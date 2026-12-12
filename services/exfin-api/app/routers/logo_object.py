"""
Opsiyonel Logo Object — varsayılan KAPALI.

KRİTİK: Havuz sorguları (/api/v1/queries/*/run) bu router'ı KULLANMAZ.
Object yalnızca nadir admin (execute / generate script) için.
LOGO_OBJECT_ENABLED=false → execute 501; generate_query havuz şablonundan üretir (Object yok).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.clients.catalog import CatalogService, get_catalog
from app.clients.logo_object_adapter import (
    LogoObjectAdapter,
    LogoObjectDisabled,
    get_logo_object_adapter,
)
from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant
from app.models.schemas import (
    GenerateQueryRequest,
    GenerateQueryResponse,
    LogoObjectRequest,
    LogoObjectResponse,
    TenantContext,
)

router = APIRouter(prefix="/api/v1/logo/object", tags=["logo-object"])

_DISABLED_DETAIL = (
    "Logo Object kapalı (LOGO_OBJECT_ENABLED=false). "
    "Sorgu çalıştırma: GET/POST /api/v1/queries/{id}/run (havuz + MSSQL). "
    "Ham SQL: POST /api/v1/database/execute. "
    "Object yalnızca nadir admin için açılır; havuz Object'i meşgul etmez."
)


def _ensure_enabled(adapter: LogoObjectAdapter) -> None:
    if not adapter.enabled:
        raise HTTPException(status_code=501, detail=_DISABLED_DETAIL)


@router.get("/status")
async def object_status(
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    settings: Settings = Depends(get_settings),
    _: dict = Depends(require_auth),
):
    st = adapter.status()
    st["default_enabled"] = False
    st["config_flag"] = "LOGO_OBJECT_ENABLED"
    st["config_value"] = settings.logo_object_enabled
    st["pool_uses_object"] = False
    st["message"] = (
        "Havuz execute Object çağırmaz. Object yalnızca /execute ve "
        "opsiyonel /generate-query (use_object=true + enabled) içindir."
    )
    return st


@router.post("/generate-query", response_model=GenerateQueryResponse)
@router.post("/generate_query", response_model=GenerateQueryResponse)
async def generate_query(
    body: GenerateQueryRequest,
    tenant: TenantContext = Depends(get_tenant),
    catalog: CatalogService = Depends(get_catalog),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    _: dict = Depends(require_auth),
):
    """
    Sorgu üretimi (admin / yardımcı).

    Varsayılan: havuz şablonlarından SQL üretir — Logo Object ÇAĞRILMAZ.
    use_object=true VE LOGO_OBJECT_ENABLED=true → Object script stub ekler (nadir).
    """
    firm = body.firm_no or tenant.firm_no
    per = body.period or tenant.period

    # 1) Havuzdan eşleştir (Object yok)
    listing = await catalog.list_queries()
    items = listing.get("data") or []
    matched: list[dict] = []

    if body.catalog_code:
        hit = await catalog.get_query(body.catalog_code)
        if hit:
            matched = [hit]
    else:
        cats = catalog.match_intent(body.intent or body.category or "")
        intent_l = (body.intent or "").lower()
        for row in items:
            if not isinstance(row, dict):
                continue
            blob = " ".join(
                str(row.get(k) or "")
                for k in ("code", "name", "category", "description_tr", "table_name")
            ).lower()
            cat = str(row.get("category") or "").lower()
            score = 0
            if body.category and body.category.lower() in cat:
                score += 3
            for c in cats:
                if c in cat or c in blob:
                    score += 2
            for token in intent_l.split():
                if len(token) > 2 and token in blob:
                    score += 1
            if score:
                matched.append({**row, "_score": score})
        matched.sort(key=lambda r: -int(r.get("_score") or 0))
        matched = matched[:5]

    if not matched and items:
        # fallback: ilk genel cari/stok
        matched = [items[0]] if items else []

    if not matched:
        return GenerateQueryResponse(
            success=False,
            sql="",
            source="catalog_template",
            logo_object_used=False,
            matched_codes=[],
            message="Havuzda eşleşen sorgu yok. YAML/Postgres kataloğunu genişletin.",
            firm_no=firm,
            period=per,
        )

    best = matched[0]
    sql = catalog.render(best, firm_no=firm, period=per)
    codes = [str(m.get("code") or m.get("id")) for m in matched]

    resp = GenerateQueryResponse(
        success=True,
        sql=sql,
        source="catalog_template",
        logo_object_used=False,
        matched_codes=codes,
        message=(
            f"Havuz şablonundan üretildi: {best.get('code')}. "
            "Object kullanılmadı. Çalıştır: POST /api/v1/queries/{id}/run"
        ),
        firm_no=firm,
        period=per,
    )
    # Opsiyonel Object stub — yalnızca use_object + LOGO_OBJECT_ENABLED
    if body.use_object and adapter.enabled:
        stub = adapter.generate_object_script(sql=sql, firm_no=firm, period=per)
        resp.source = "logo_object"
        resp.logo_object_used = True
        resp.message = (
            "SQL havuzdan; Object OpenDirect script stub hazır (admin). "
            f"Pool run Object çağırmaz. stub_pattern={stub.get('pattern')}"
        )
    elif body.use_object and not adapter.enabled:
        resp.message += (
            " | use_object istendi ama LOGO_OBJECT_ENABLED=false — "
            "yalnızca havuz şablonu döndü."
        )
    return resp


@router.post("/execute", response_model=LogoObjectResponse)
async def object_execute(
    body: LogoObjectRequest,
    tenant: TenantContext = Depends(get_tenant),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    _: dict = Depends(require_auth),
):
    _ensure_enabled(adapter)
    try:
        return await adapter.execute(
            body,
            firm_no=body.firm_no or tenant.firm_no,
            period=body.period or tenant.period,
        )
    except LogoObjectDisabled as e:
        raise HTTPException(status_code=501, detail=str(e)) from e


@router.post("/script", response_model=LogoObjectResponse)
async def object_script(
    body: LogoObjectRequest,
    tenant: TenantContext = Depends(get_tenant),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    _: dict = Depends(require_auth),
):
    body.operation = "execute_script"
    return await object_execute(body=body, tenant=tenant, adapter=adapter, _=_)


@router.post("/open-firm", response_model=LogoObjectResponse)
async def object_open_firm(
    body: LogoObjectRequest,
    tenant: TenantContext = Depends(get_tenant),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    _: dict = Depends(require_auth),
):
    body.operation = "open_firm"
    return await object_execute(body=body, tenant=tenant, adapter=adapter, _=_)


@router.post("/get-table", response_model=LogoObjectResponse)
async def object_get_table(
    body: LogoObjectRequest,
    tenant: TenantContext = Depends(get_tenant),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    _: dict = Depends(require_auth),
):
    body.operation = "get_table"
    return await object_execute(body=body, tenant=tenant, adapter=adapter, _=_)
