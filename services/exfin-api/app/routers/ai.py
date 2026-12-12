"""NL→SQL — auth gateway AI'ya proxy; yoksa lokal stub."""

from __future__ import annotations

from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException

from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.models.schemas import NlToSqlRequest

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])


@router.post("/nl-to-sql")
async def nl_to_sql(
    body: NlToSqlRequest,
    settings: Settings = Depends(get_settings),
    identity: dict = Depends(require_auth),
):
    if not settings.nl2sql_enabled:
        raise HTTPException(status_code=501, detail="NL-to-SQL disabled")

    if not body.query.strip():
        raise HTTPException(status_code=400, detail="query required")

    # Prefer auth gateway AI (OpenAI/OpenRouter + logo memory)
    url = settings.auth_ai_url
    if url:
        headers: dict[str, str] = {"Content-Type": "application/json"}
        # Forward bearer if present in identity claims path — callers should send Authorization
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                resp = await client.post(
                    url,
                    json={
                        "query": body.query,
                        "language": body.language,
                        "module": body.module,
                    },
                    headers=headers,
                )
            if resp.status_code < 400:
                data: Any = resp.json()
                return {"success": True, "source": "auth_gateway", "data": data}
        except Exception:
            pass

    # Local stub — güvenli placeholder; gerçek üretimde gateway kullanın
    firm = body.firm_no or "001"
    hint = body.query.replace("'", "''")[:80]
    sql = (
        f"-- stub NL→SQL for: {hint}\n"
        f"SELECT TOP 100 * FROM LG_{firm}_CLCARD WITH (NOLOCK)"
    )
    return {
        "success": True,
        "source": "local_stub",
        "data": {
            "sql": sql,
            "explanation": "Yerel stub. AUTH_AI_URL / services/auth AI sağlayıcısını yapılandırın.",
            "identity": identity.get("sub"),
        },
    }
