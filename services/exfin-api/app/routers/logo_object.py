"""
Opsiyonel Logo Object — varsayılan KAPALI.

KRİTİK: Havuz sorguları (/api/v1/queries/*/run) bu router'ı KULLANMAZ.
Politika:
  - Okuma = MSSQL (READ_VIA_OBJECT=false varsayılan; get_table opt-in)
  - Yazma = yalnız Object (WRITE_ENABLED); MSSQL DML yok
  - Idle: tek yazma / kuyruk (IDLE_POLICY + max_concurrent)
"""

from __future__ import annotations

import json
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException

from app.clients.catalog import CatalogService, get_catalog
from app.clients.logo_object_adapter import (
    LogoObjectAdapter,
    LogoObjectBusy,
    LogoObjectDisabled,
    LogoObjectReadDisabled,
    LogoObjectWriteDisabled,
    get_logo_object_adapter,
)
from app.clients.object_catalog import load_object_dll_catalog, object_schema_for_ai
from app.clients.logo_rest import LogoRestClient, get_logo_client
from app.clients.mssql import MssqlClient, get_mssql_client
from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.middleware.tenant import get_tenant
from app.models.schemas import (
    CreateDocumentRequest,
    CreateDocumentResponse,
    GenerateQueryRequest,
    GenerateQueryResponse,
    LogoObjectRequest,
    LogoObjectResponse,
    TenantContext,
    WriteFromQueryRequest,
    WriteFromQueryResponse,
)
from app.rabbitmq import get_rabbitmq_client
from app.routers.database import _execute_via_best_path

router = APIRouter(prefix="/api/v1/logo/object", tags=["logo-object"])

_DISABLED_DETAIL = (
    "Logo Object kapalı (LOGO_OBJECT_ENABLED=false). "
    "Sorgu çalıştırma: GET/POST /api/v1/queries/{id}/run (havuz + MSSQL). "
    "Ham SQL: POST /api/v1/database/execute (yalnız SELECT). "
    "Object yalnızca nadir admin / yazma için açılır; havuz Object'i meşgul etmez."
)

_WRITE_DISABLED_DETAIL = (
    "Logo Object yazma kapalı (LOGO_OBJECT_WRITE_ENABLED=false). "
    "Belge oluşturma için Setup'ta 'Yazma: Object (opsiyonel)' tikini açın "
    "veya .env: LOGO_OBJECT_WRITE_ENABLED=true. "
    "MSSQL DML açılmaz; yazma yalnızca Object COM/EXE."
)

_READ_DISABLED_DETAIL = (
    "Object ile okuma kapalı (LOGO_OBJECT_READ_VIA_OBJECT=false). "
    "Okuma: MSSQL — /api/v1/queries/*/run veya /api/v1/database/execute. "
    "get_table / open_firm için Setup'ta 'Object ile okuma (önerilmez)' veya "
    ".env LOGO_OBJECT_READ_VIA_OBJECT=true."
)


def _ensure_enabled(adapter: LogoObjectAdapter) -> None:
    if not adapter.enabled:
        raise HTTPException(status_code=501, detail=_DISABLED_DETAIL)


def _ensure_write(adapter: LogoObjectAdapter) -> None:
    _ensure_enabled(adapter)
    if not adapter.write_enabled:
        raise HTTPException(status_code=403, detail=_WRITE_DISABLED_DETAIL)


def _ensure_read_via_object(adapter: LogoObjectAdapter) -> None:
    _ensure_enabled(adapter)
    if not adapter.read_via_object:
        raise HTTPException(status_code=403, detail=_READ_DISABLED_DETAIL)


def _map_row(
    row: dict[str, Any],
    payload_map: Optional[dict[str, str]],
) -> dict[str, Any]:
    if not payload_map:
        return dict(row)
    out: dict[str, Any] = {}
    for dest, src in payload_map.items():
        if src in row:
            out[dest] = row[src]
        else:
            # case-insensitive kolon
            hit = next(
                (row[k] for k in row if str(k).lower() == str(src).lower()),
                None,
            )
            out[dest] = hit
    return out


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
    st["write_config_flag"] = "LOGO_OBJECT_WRITE_ENABLED"
    st["write_config_value"] = settings.logo_object_write_enabled
    st["write_enabled"] = adapter.write_enabled
    st["read_via_object"] = adapter.read_via_object
    st["read_policy"] = "mssql" if not adapter.read_via_object else "object_opt_in"
    st["pool_uses_object"] = False
    st["mssql_dml"] = False
    st["endpoints"] = {
        "schema": "GET /api/v1/logo/object/schema",
        "documents": "POST /api/v1/logo/object/documents",
        "write_from_query": "POST /api/v1/logo/object/write-from-query",
        "execute": "POST /api/v1/logo/object/execute",
        "generate_query": "POST /api/v1/logo/object/generate-query",
        "logs": "GET /api/v1/logo/object/logs",
    }
    try:
        from app.logo_object_log import log_paths

        st["log_files"] = log_paths()
    except Exception:
        st["log_files"] = None
    st["schema_catalog"] = "config/object/object_dll_catalog.json"
    st["message"] = (
        "Okuma: MSSQL (havuz / database/execute). "
        "Object okuma opt-in (READ_VIA_OBJECT). "
        "Yazma: WRITE_ENABLED + /documents veya /write-from-query. "
        f"Idle: {adapter.idle_policy} / max={adapter._write_limiter.max_concurrent}. "
        "MSSQL DML yok. Object şema: GET /schema (NL→SQL birincil kaynak değil)."
    )
    return st


@router.get("/logs")
async def object_logs(
    source: str = "error",
    tail: int = 200,
    errors_only: bool = False,
    _: dict = Depends(require_auth),
):
    """
    Logo Object audit / hata loglari (RotatingFileHandler).
    source: error | all | jsonl — WinForms Setup ayni dosyalari lokal okur.
    """
    from app.logo_object_log import ensure_logo_object_logging, read_logo_object_logs

    ensure_logo_object_logging()
    return read_logo_object_logs(
        source=source,
        tail=tail,
        errors_only=errors_only,
    )


@router.get("/schema")
async def object_schema(
    compact: bool = True,
    _: dict = Depends(require_auth),
):
    """
    Object DLL / COM yazma şeması (metadata).
    LOGO_OBJECT_ENABLED gerekmez — dosya katalogudur; COM çağrılmaz.
    NL→SQL rapor üretiminde birincil kaynak değildir; write/hibrit AI context için.
    """
    if compact:
        return {
            "source": "object_dll_catalog",
            "for_nl_to_sql": False,
            "catalog": object_schema_for_ai(compact=True),
        }
    return {
        "source": "object_dll_catalog",
        "for_nl_to_sql": False,
        "catalog": load_object_dll_catalog(),
    }


@router.post("/documents", response_model=CreateDocumentResponse)
async def create_document(
    body: CreateDocumentRequest,
    tenant: TenantContext = Depends(get_tenant),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    _: dict = Depends(require_auth),
):
    """
    Güvenli belge oluşturma (document_type allowlist).
    LOGO_OBJECT_ENABLED + LOGO_OBJECT_WRITE_ENABLED gerekir.
    MSSQL'e INSERT/UPDATE yok — yalnızca Object Runtime.
    İstemci zaten MSSQL'den okuduysa payload'ı burada gönderir.
    """
    _ensure_write(adapter)
    try:
        return await adapter.create_document(
            body,
            firm_no=body.firm_no or tenant.firm_no,
            period=body.period or tenant.period,
        )
    except LogoObjectDisabled as e:
        raise HTTPException(status_code=501, detail=str(e)) from e
    except LogoObjectWriteDisabled as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except LogoObjectBusy as e:
        raise HTTPException(status_code=429, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/write-from-query", response_model=WriteFromQueryResponse)
async def write_from_query(
    body: WriteFromQueryRequest,
    tenant: TenantContext = Depends(get_tenant),
    catalog: CatalogService = Depends(get_catalog),
    mssql: MssqlClient = Depends(get_mssql_client),
    logo: LogoRestClient = Depends(get_logo_client),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    settings: Settings = Depends(get_settings),
    _: dict = Depends(require_auth),
):
    """
    Hibrit: MSSQL SELECT (query_id veya sql) → satırlar → Object create_document/script.
    Object get_table kullanılmaz. MSSQL DML yok.
    """
    _ensure_write(adapter)

    firm = body.firm_no or tenant.firm_no
    per = body.period or tenant.period
    qid = (body.query_id or "").strip() or None
    sql = (body.sql or "").strip() or None

    if not qid and not sql:
        raise HTTPException(
            status_code=400,
            detail="query_id veya sql (SELECT) zorunlu — okuma MSSQL üzerinden",
        )

    catalog_item = None
    if qid:
        catalog_item = await catalog.get_query(qid)
        if not catalog_item:
            raise HTTPException(status_code=404, detail=f"Havuz sorgusu yok: {qid}")

    # Opsiyonel kuyruk: use_queue veya idle_policy=queue + busy
    want_queue = bool(body.use_queue) or (
        adapter.idle_policy == "queue"
        and adapter._write_limiter.in_flight >= adapter._write_limiter.max_concurrent
    )
    if want_queue:
        rabbit = get_rabbitmq_client()
        qname = getattr(settings, "logo_object_write_queue", "") or "exfin.object.writes"
        enq = rabbit.enqueue_object_write(
            body=body.model_dump(),
            tenant_code=getattr(tenant, "tenant_code", "") or "",
            firm_no=firm,
            period=per,
            queue=qname,
        )
        if enq.get("queued"):
            return WriteFromQueryResponse(
                success=True,
                operation="write_from_query",
                source_read="mssql",
                query_id=qid,
                rows_read=0,
                writes_attempted=0,
                writes_ok=0,
                document_type=body.document_type,
                results=None,
                queued=True,
                job_id=str(enq.get("job_id") or ""),
                message=(
                    "Object yazma RabbitMQ kuyruğuna alındı "
                    f"(queue={enq.get('queue')}). Worker ayrı süreçte işler."
                ),
                enabled=adapter.enabled,
                write_enabled=adapter.write_enabled,
                firm_no=firm,
                period=per,
            )
        if body.use_queue:
            raise HTTPException(
                status_code=503,
                detail=(
                    "use_queue=true ama RabbitMQ kuyruğa alamadı "
                    f"({enq.get('message')}). RABBITMQ_URL / LOGO_OBJECT_WRITE_QUEUE kontrol edin."
                ),
            )
        # idle_policy=queue ama rabbit yok → senkron devam

    if catalog_item is not None:
        sql = catalog.render(
            catalog_item,
            firm_no=firm,
            period=per,
            params=body.params,
        )

    assert sql is not None

    try:
        result = await _execute_via_best_path(
            sql,
            tenant=tenant,
            mssql=mssql,
            logo=logo,
            firm_no=firm,
            period=per,
            force_refresh=True,
            cache_key=f"object-wfq:{qid or 'sql'}:{firm}:{per}",
        )
    except HTTPException:
        raise

    rows_raw = result.get("data") if isinstance(result, dict) else []
    if not isinstance(rows_raw, list):
        rows_raw = []
    rows: list[dict[str, Any]] = [
        r for r in rows_raw if isinstance(r, dict)
    ][: max(1, int(body.max_rows))]

    write_mode = (body.write_mode or "create_document").strip().lower()
    results: list[Any] = []
    writes_ok = 0
    writes_attempted = 0

    try:
        if write_mode == "script":
            writes_attempted = 1
            mapped = [_map_row(r, body.payload_map) for r in rows]
            tmpl = body.script_template or (
                "// write-from-query stub\n"
                f"// firm={firm} period={per} type={body.document_type}\n"
                "// rows={rows_json}\n"
            )
            script = (
                tmpl.replace("{rows_json}", json.dumps(mapped, ensure_ascii=False, default=str))
                .replace("{firm_no}", str(firm))
                .replace("{period}", str(per))
                .replace("{document_type}", str(body.document_type))
            )
            resp = await adapter.execute(
                LogoObjectRequest(
                    operation="execute_script",
                    firm_no=firm,
                    period=per,
                    payload={"script": script},
                ),
                firm_no=firm,
                period=per,
            )
            results.append(resp.model_dump())
            if resp.success:
                writes_ok = 1
        elif body.per_row:
            for row in rows:
                writes_attempted += 1
                data = _map_row(row, body.payload_map)
                doc = await adapter.create_document(
                    CreateDocumentRequest(
                        document_type=body.document_type,
                        firm_no=firm,
                        period=per,
                        xml=body.xml,
                        data=data,
                        post=body.post,
                    ),
                    firm_no=firm,
                    period=per,
                )
                results.append(doc.model_dump())
                if doc.success:
                    writes_ok += 1
        else:
            writes_attempted = 1
            mapped = [_map_row(r, body.payload_map) for r in rows]
            data = {body.rows_field or "lines": mapped}
            doc = await adapter.create_document(
                CreateDocumentRequest(
                    document_type=body.document_type,
                    firm_no=firm,
                    period=per,
                    xml=body.xml,
                    data=data,
                    post=body.post,
                ),
                firm_no=firm,
                period=per,
            )
            results.append(doc.model_dump())
            if doc.success:
                writes_ok = 1
    except LogoObjectDisabled as e:
        raise HTTPException(status_code=501, detail=str(e)) from e
    except LogoObjectWriteDisabled as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except LogoObjectBusy as e:
        raise HTTPException(status_code=429, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    ok = writes_ok > 0 and writes_ok == writes_attempted
    return WriteFromQueryResponse(
        success=ok,
        operation="write_from_query",
        source_read=str(result.get("source") or "mssql") if isinstance(result, dict) else "mssql",
        query_id=qid,
        rows_read=len(rows),
        writes_attempted=writes_attempted,
        writes_ok=writes_ok,
        document_type=body.document_type,
        results=results,
        queued=False,
        message=(
            f"MSSQL’den {len(rows)} satır okundu; Object yazma "
            f"{writes_ok}/{writes_attempted} başarılı. "
            "get_table kullanılmadı; MSSQL DML yok."
        ),
        enabled=adapter.enabled,
        write_enabled=adapter.write_enabled,
        firm_no=firm,
        period=per,
    )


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
    """
    Doğrulanmış Object işlemi.
    Okuma (opt-in READ_VIA_OBJECT): open_firm / get_table / get_object.
    Yazma: create_document / execute_script / custom (WRITE_ENABLED + allowlist).
    """
    _ensure_enabled(adapter)
    try:
        return await adapter.execute(
            body,
            firm_no=body.firm_no or tenant.firm_no,
            period=body.period or tenant.period,
        )
    except LogoObjectDisabled as e:
        raise HTTPException(status_code=501, detail=str(e)) from e
    except LogoObjectWriteDisabled as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except LogoObjectReadDisabled as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except LogoObjectBusy as e:
        raise HTTPException(status_code=429, detail=str(e)) from e


@router.post("/script", response_model=LogoObjectResponse)
async def object_script(
    body: LogoObjectRequest,
    tenant: TenantContext = Depends(get_tenant),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    _: dict = Depends(require_auth),
):
    _ensure_write(adapter)
    body.operation = "execute_script"
    return await object_execute(body=body, tenant=tenant, adapter=adapter, _=_)


@router.post("/open-firm", response_model=LogoObjectResponse)
async def object_open_firm(
    body: LogoObjectRequest,
    tenant: TenantContext = Depends(get_tenant),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    _: dict = Depends(require_auth),
):
    _ensure_read_via_object(adapter)
    body.operation = "open_firm"
    return await object_execute(body=body, tenant=tenant, adapter=adapter, _=_)


@router.post("/get-table", response_model=LogoObjectResponse)
async def object_get_table(
    body: LogoObjectRequest,
    tenant: TenantContext = Depends(get_tenant),
    adapter: LogoObjectAdapter = Depends(get_logo_object_adapter),
    _: dict = Depends(require_auth),
):
    _ensure_read_via_object(adapter)
    body.operation = "get_table"
    return await object_execute(body=body, tenant=tenant, adapter=adapter, _=_)
