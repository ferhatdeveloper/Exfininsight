"""
NL→SQL — auth gateway AI proxy; Object DLL doğrudan SQL üretmez.

Akış: Soru → API AI (OpenAI/gateway) + opsiyonel şema/Object metadata
    → SQL → (save_to_pool) ortak havuz (pool_nl_saved.yaml).
Object yoksa MSSQL-only şablon/stub ile devam.
"""

from __future__ import annotations

import hashlib
import re
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException

from app.clients.catalog import CatalogService, get_catalog
from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.models.schemas import NlToSqlRequest

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])


def _extract_sql(payload: Any) -> Optional[str]:
    if isinstance(payload, str) and "SELECT" in payload.upper():
        return payload.strip()
    if not isinstance(payload, dict):
        return None
    for key in ("sql", "sql_template", "query", "statement"):
        val = payload.get(key)
        if isinstance(val, str) and "SELECT" in val.upper():
            return val.strip()
    data = payload.get("data")
    if isinstance(data, dict):
        return _extract_sql(data)
    return None


@router.post("/nl-to-sql")
async def nl_to_sql(
    body: NlToSqlRequest,
    settings: Settings = Depends(get_settings),
    catalog: CatalogService = Depends(get_catalog),
    identity: dict = Depends(require_auth),
):
    if not settings.nl2sql_enabled:
        raise HTTPException(status_code=501, detail="NL-to-SQL disabled")

    if not body.query.strip():
        raise HTTPException(status_code=400, detail="query required")

    # Intent → mevcut havuz kategorileri (şema ipucu)
    intent_cats = catalog.match_intent(body.query)

    source = "local_stub"
    data: Any = None
    object_meta_used = False

    # Opsiyonel: Logo Object metadata (SQL üretmez; tablo/alan ipucu)
    if settings.logo_object_enabled:
        try:
            from app.clients.logo_object_adapter import get_logo_object_adapter  # type: ignore

            adapter = get_logo_object_adapter()
            if adapter and getattr(adapter, "configured", False):
                object_meta_used = True
        except Exception:
            object_meta_used = False

    # Prefer auth gateway AI (OpenAI/OpenRouter + logo memory)
    url = (settings.auth_ai_url or "").strip()
    if url:
        headers: dict[str, str] = {"Content-Type": "application/json"}
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                resp = await client.post(
                    url,
                    json={
                        "query": body.query,
                        "language": body.language,
                        "module": body.module or (intent_cats[0] if intent_cats else None),
                        "firm_no": body.firm_no,
                        "intent_categories": intent_cats,
                        "object_metadata_hint": object_meta_used,
                    },
                    headers=headers,
                )
            if resp.status_code < 400:
                data = resp.json()
                source = "auth_gateway"
        except Exception:
            pass

    if data is None:
        # Local stub — güvenli placeholder; gerçek üretimde gateway kullanın
        firm = body.firm_no or "001"
        hint = body.query.replace("'", "''")[:80]
        cat = intent_cats[0] if intent_cats else "cari"
        if cat in ("stok",):
            sql = (
                f"-- stub NL→SQL ({cat}): {hint}\n"
                f"SELECT TOP 500 I.CODE, I.NAME, SUM(ST.ONHAND) AS ELDEKI\n"
                f"FROM LG_{firm}_ITEMS I WITH (NOLOCK)\n"
                f"LEFT JOIN LV_{firm}_01_STINVTOT ST WITH (NOLOCK) ON ST.STOCKREF = I.LOGICALREF\n"
                f"GROUP BY I.CODE, I.NAME\nORDER BY ELDEKI DESC"
            )
        elif cat in ("sabit",):
            sql = (
                f"-- stub NL→SQL (sabit kıymet): {hint}\n"
                f"SELECT TOP 500 CODE, DEFINITION_, SPECODE\n"
                f"FROM LG_{firm}_ITEMS WITH (NOLOCK)\n"
                f"WHERE CARDTYPE = 4\nORDER BY CODE"
            )
        else:
            sql = (
                f"-- stub NL→SQL ({cat}): {hint}\n"
                f"SELECT TOP 500 CODE, DEFINITION_, CITY\n"
                f"FROM LG_{firm}_CLCARD WITH (NOLOCK)\n"
                f"WHERE ACTIVE = 0\nORDER BY CODE"
            )
        data = {
            "sql": sql,
            "explanation": (
                "Yerel stub. AUTH_AI_URL / gateway yapılandırın. "
                "Object DLL doğrudan NL SQL üretmez; API AI + şema kullanılır."
            ),
            "identity": identity.get("sub"),
            "intent_categories": intent_cats,
        }
        source = "local_stub"

    sql_out = _extract_sql(data)
    pool_saved = None
    if body.save_to_pool and sql_out:
        name = (body.pool_name or body.query.strip()[:80] or "NL sorgu").strip()
        code = (body.pool_code or "").strip()
        if not code:
            slug = re.sub(r"[^a-zA-Z0-9]+", "-", name.lower()).strip("-")[:36]
            code = f"nl-{slug}-{hashlib.sha1(sql_out.encode()).hexdigest()[:8]}"
        # FirmNo placeholder’a çevir (havuz şablonu)
        tmpl = re.sub(r"LG_\d{3}_", "LG_{FirmNo}_", sql_out)
        tmpl = re.sub(r"LV_\d{3}_\d{2}_", "LV_{FirmNo}_{Period}_", tmpl)
        pool_saved = catalog.save_to_pool_file(
            query_id=code,
            code=code,
            name=name,
            sql_template=tmpl,
            category=body.pool_category or "nl_saved",
            description_tr=f"NL→SQL: {body.query.strip()[:120]}",
        )

    return {
        "success": True,
        "source": source,
        "object_dll_generates_sql": False,
        "object_metadata_used": object_meta_used,
        "flow": "api_ai_schema_optional_object_meta_then_sql_then_pool",
        "intent_categories": intent_cats,
        "data": data,
        "sql": sql_out,
        "pool_saved": pool_saved,
    }
