"""Logo Object DLL catalog loader — metadata only; does not call COM."""

from __future__ import annotations

import json
import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

# services/exfin-api/app/clients → parents[2] = services/exfin-api
_API_ROOT = Path(__file__).resolve().parents[2]
_CANDIDATES = (
    _API_ROOT / "config" / "object" / "object_dll_catalog.json",
    # monorepo fallback
    _API_ROOT.parents[1] / "db" / "seed" / "logo_object" / "object_dll_catalog.json",
)


@lru_cache(maxsize=1)
def load_object_dll_catalog() -> dict[str, Any]:
    for path in _CANDIDATES:
        if path.is_file():
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                data["_loaded_from"] = str(path)
                return data
            except Exception as e:
                logger.warning("object catalog read failed %s: %s", path, e)
    return {
        "title": "Logo Object DLL catalog",
        "error": "catalog file not found",
        "document_types_allowlist": [],
        "policy": {
            "nl_to_sql": "Do not inject into report SQL prompts",
            "primary_read": "mssql",
        },
        "_loaded_from": None,
    }


def object_schema_for_ai(*, compact: bool = True) -> dict[str, Any]:
    """Optional Object write context for AI report builder — not for NL→SQL."""
    cat = load_object_dll_catalog()
    if not compact:
        return cat
    return {
        "title": cat.get("title"),
        "purpose": cat.get("purpose"),
        "policy": cat.get("policy"),
        "document_types_allowlist": cat.get("document_types_allowlist"),
        "create_document_payload": cat.get("create_document_payload"),
        "write_from_query": {
            "endpoint": (cat.get("write_from_query") or {}).get("endpoint"),
            "read_path": (cat.get("write_from_query") or {}).get("read_path"),
            "fields": (cat.get("write_from_query") or {}).get("fields"),
            "map_hints": (cat.get("write_from_query") or {}).get("map_hints"),
        },
        "script_api": cat.get("script_api"),
        "get_table": cat.get("get_table"),
        "endpoints": cat.get("endpoints"),
        "fixture_document_types": sorted((cat.get("fixtures") or {}).keys()),
        "_loaded_from": cat.get("_loaded_from"),
    }
