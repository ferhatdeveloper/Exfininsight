#!/usr/bin/env python3
"""Generate Object DLL catalog from adapter constants + fixture XML (no invention)."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API = ROOT / "services" / "exfin-api"
sys.path.insert(0, str(API))

from app.clients.logo_object_adapter import (  # noqa: E402
    DEFAULT_DOCUMENT_TYPES,
    READ_OPERATIONS,
    WRITE_OPERATIONS,
)

FIX = API / "fixtures" / "logo_object"


def xml_tags(path: Path) -> list[str]:
    text = path.read_text(encoding="utf-8", errors="replace")
    tags = re.findall(r"<([A-Z][A-Z0-9_]*)\b", text)
    seen: set[str] = set()
    out: list[str] = []
    for t in tags:
        if t not in seen:
            seen.add(t)
            out.append(t)
    return out


def fixture_meta(folder: str) -> dict:
    d = FIX / folder
    samples = sorted(d.glob("*.xml"))
    if not samples:
        return {
            "document_type": folder,
            "fixture_dir": str(d.relative_to(ROOT)),
            "sample_fields": [],
        }
    tags = xml_tags(samples[0])
    return {
        "document_type": folder,
        "fixture_dir": str(d.relative_to(ROOT)),
        "sample_xml": str(samples[0].relative_to(ROOT)),
        "root_tag": tags[0] if tags else folder,
        "sample_fields": tags[:80],
    }


def build() -> dict:
    fixtures = {
        name: fixture_meta(name)
        for name in ("SALES_INVOICES", "DAT_LOCAL", "STORAGE_TRANSFER")
    }
    return {
        "title": "Logo Object DLL / COM adapter catalog",
        "purpose": (
            "Write / hybrid Object context for AI and admin — "
            "NOT primary for NL→SQL report generation"
        ),
        "source_of_truth": [
            "services/exfin-api/app/clients/logo_object_adapter.py",
            "services/exfin-api/app/models/schemas.py "
            "(CreateDocumentRequest, WriteFromQueryRequest)",
            "services/exfin-api/fixtures/logo_object/",
        ],
        "policy": {
            "default_enabled": False,
            "primary_read": "mssql",
            "mssql_dml": False,
            "pool_uses_object": False,
            "read_via_object": "opt-in LOGO_OBJECT_READ_VIA_OBJECT",
            "write": "LOGO_OBJECT_WRITE_ENABLED + allowlist",
            "nl_to_sql": "Do not inject this catalog into report SQL prompts by default",
        },
        "runtime_modes": ["auto", "com", "exe", "http", "stub"],
        "com_progid_default": "UnityObjects.UnityApplication",
        "com_progid_candidates": [
            "UnityObjects.UnityApplication",
            "Logo.Object",
            "UnityAppServer",
            "Logo.UnityObjects",
            "UnityObjects.Application",
        ],
        "read_operations": sorted(READ_OPERATIONS),
        "write_operations": sorted(WRITE_OPERATIONS),
        "document_types_allowlist": sorted(DEFAULT_DOCUMENT_TYPES),
        "create_document_payload": {
            "fields": [
                {
                    "name": "document_type",
                    "required": True,
                    "description": "Allowlist Object belge tipi",
                },
                {"name": "firm_no", "required": False},
                {"name": "period", "required": False},
                {
                    "name": "xml",
                    "required": False,
                    "description": "Object XML gövdesi (LoadFromXML/LoadXML/ImportXML/SetXML)",
                },
                {
                    "name": "data",
                    "required": False,
                    "description": "Alan haritası → COM setattr",
                },
                {
                    "name": "post",
                    "required": False,
                    "default": False,
                    "description": "Post/Apply/Save/Update dene",
                },
            ],
            "com_hooks": {
                "create": ["NewDocument", "CreateDocument"],
                "load_xml": ["LoadFromXML", "LoadXML", "ImportXML", "SetXML"],
                "post": ["Post", "Apply", "Save", "Update"],
            },
        },
        "write_from_query": {
            "endpoint": "POST /api/v1/logo/object/write-from-query",
            "read_path": "mssql (query_id pool or SELECT sql) — Object get_table NOT used",
            "fields": [
                {"name": "query_id", "required": False},
                {"name": "sql", "required": False, "description": "SELECT/WITH only"},
                {"name": "document_type", "required": True},
                {
                    "name": "write_mode",
                    "required": False,
                    "enum": ["create_document", "script"],
                    "default": "create_document",
                },
                {
                    "name": "payload_map",
                    "required": False,
                    "description": "Object field → MSSQL column",
                },
                {"name": "per_row", "required": False, "default": True},
                {"name": "rows_field", "required": False, "default": "lines"},
                {
                    "name": "script_template",
                    "required": False,
                    "placeholders": [
                        "{rows_json}",
                        "{firm_no}",
                        "{period}",
                        "{document_type}",
                    ],
                },
                {"name": "post", "required": False, "default": False},
                {"name": "max_rows", "required": False, "default": 100, "max": 5000},
                {"name": "use_queue", "required": False, "default": False},
            ],
            "map_hints": [
                {
                    "mssql_table": "LG_CLCARD",
                    "object_fields": ["ARP_CODE", "CODE"],
                    "note": "cari kod → ARP_CODE (SALES_INVOICES örneği)",
                },
                {
                    "mssql_table": "LG_ITEMS",
                    "object_fields": ["MASTER_CODE", "ITEM_CODE"],
                    "note": "stok kod → MASTER_CODE / ITEM_CODE",
                },
                {
                    "mssql_table": "LG_STLINE",
                    "object_fields": ["QUANTITY", "PRICE", "UNIT_CODE"],
                    "note": "satır miktar/fiyat",
                },
                {
                    "mssql_table": "LG_INVOICE",
                    "object_fields": ["NUMBER", "DATE", "TYPE"],
                    "note": "fatura başlık",
                },
            ],
        },
        "script_api": {
            "generate_stub_pattern": "NewQuery+Statement+OpenDirect",
            "admin_only": True,
            "pool_execute_uses_script": False,
            "stub_example_comment": (
                "UnityApp.NewQuery(); Qry.Statement; Qry.OpenDirect(); First/Next/Close"
            ),
            "execute_operations": ["execute_script", "run_script", "script"],
            "com_methods": ["ExecuteScript", "RunScript"],
        },
        "get_table": {
            "opt_in": True,
            "flag": "LOGO_OBJECT_READ_VIA_OBJECT",
            "default": False,
            "operations": ["get_table", "table"],
            "com_methods": ["GetTable", "Table"],
            "payload": {"name": "table name string"},
            "recommendation": (
                "Rapor okuma için kullanma; MSSQL /queries/*/run tercih et"
            ),
        },
        "open_firm": {
            "opt_in": True,
            "operations": ["open_firm", "open"],
            "login_hooks": ["Login", "Connect", "Open"],
        },
        "custom": {
            "requires": [
                "LOGO_OBJECT_WRITE_ENABLED",
                "LOGO_OBJECT_CUSTOM_METHODS allowlist",
            ],
            "payload": {"method": "string", "args": "list", "kwargs": "dict"},
        },
        "endpoints": {
            "status": "GET /api/v1/logo/object/status",
            "schema": "GET /api/v1/logo/object/schema",
            "documents": "POST /api/v1/logo/object/documents",
            "write_from_query": "POST /api/v1/logo/object/write-from-query",
            "execute": "POST /api/v1/logo/object/execute",
            "script": "POST /api/v1/logo/object/script",
            "open_firm": "POST /api/v1/logo/object/open-firm",
            "get_table": "POST /api/v1/logo/object/get-table",
            "generate_query": "POST /api/v1/logo/object/generate-query",
        },
        "fixtures": fixtures,
        "notes": [
            "Bu catalog Object yazma şemasıdır; logo_tables MSSQL rapor belleğinden ayrıdır.",
            "Allowlist dışı document_type adapter tarafından reddedilir.",
            "Fixture alanları örnek XML'den çıkarılmıştır; canlı Runtime sürümüne göre değişebilir.",
        ],
    }


def main() -> int:
    catalog = build()
    text = json.dumps(catalog, ensure_ascii=False, indent=2) + "\n"
    outs = [
        API / "config" / "object" / "object_dll_catalog.json",
        ROOT / "db" / "seed" / "logo_object" / "object_dll_catalog.json",
    ]
    for out in outs:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")
        print(f"Wrote {out.relative_to(ROOT)}")
    print(
        "doc_types=",
        len(catalog["document_types_allowlist"]),
        "fixtures=",
        list(catalog["fixtures"]),
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
