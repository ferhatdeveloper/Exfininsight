"""Logo REST catalog loader — metadata only; does not call upstream REST."""

from __future__ import annotations

import json
import logging
from functools import lru_cache
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

_API_ROOT = Path(__file__).resolve().parents[2]
_CANDIDATES = (
    _API_ROOT / "config" / "logo-rest" / "logo_rest_catalog.json",
    _API_ROOT.parents[1] / "db" / "seed" / "logo_rest" / "logo_rest_catalog.json",
)


@lru_cache(maxsize=1)
def load_logo_rest_catalog() -> dict[str, Any]:
    for path in _CANDIDATES:
        if path.is_file():
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                data["_loaded_from"] = str(path)
                return data
            except Exception as e:
                logger.warning("logo rest catalog read failed %s: %s", path, e)
    return {
        "title": "Logo REST catalog",
        "error": "catalog file not found",
        "resources": [],
        "policy": {
            "nl_to_sql": "Do not inject into report SQL prompts",
            "primary_read": "mssql",
        },
        "_loaded_from": None,
    }


def rest_schema_for_ai(*, compact: bool = True) -> dict[str, Any]:
    """Optional REST context for AI — not for NL→SQL prompt bloat."""
    cat = load_logo_rest_catalog()
    if not compact:
        return cat
    resources = cat.get("resources") or []
    return {
        "title": cat.get("title"),
        "purpose": cat.get("purpose"),
        "policy": cat.get("policy"),
        "upstream_service": {
            "typical_base": (cat.get("upstream_service") or {}).get("typical_base"),
            "auth": (cat.get("upstream_service") or {}).get("auth"),
            "verified_resource_examples": (cat.get("upstream_service") or {}).get(
                "verified_resource_examples"
            ),
            "openapi_swagger_in_repo": (cat.get("upstream_service") or {}).get(
                "openapi_swagger_in_repo"
            ),
        },
        "exfin_proxy": {
            "prefix": (cat.get("exfin_proxy") or {}).get("prefix"),
            "endpoints": [
                {"method": e.get("method"), "path": e.get("path")}
                for e in ((cat.get("exfin_proxy") or {}).get("endpoints") or [])
            ],
        },
        "crud_pattern": cat.get("crud_pattern"),
        "resources_sample": [
            {
                "rest_path": r.get("rest_path"),
                "xml_root": r.get("xml_root"),
                "description_tr": r.get("description_tr"),
                "path_pattern": r.get("path_pattern"),
            }
            for r in resources[:40]
        ],
        "resources_stats": cat.get("resources_stats"),
        "unknowns": cat.get("unknowns"),
        "attribution": cat.get("attribution"),
        "endpoints_meta": cat.get("endpoints_meta"),
        "_loaded_from": cat.get("_loaded_from"),
    }
