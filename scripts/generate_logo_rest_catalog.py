#!/usr/bin/env python3
"""
Logo REST service catalog — yalnızca kanıtlı kaynaklardan.

Katmanlar:
  1) Exfin proxy (repo kodu) — kesin
  2) Upstream probe path'leri (logo_rest.py) — denenen; 404 olabilir
  3) Tiger REST resource adları (topluluk kaynak haritası) — isim listesi; DTO uydurma yok
  4) Auth örnekleri (Logo Polaris WMS HttpSample) — kanıtlı örnek

Uydurma endpoint/DTO yazılmaz; bilinmeyenler evidence=unknown/stub işaretlenir.
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API = ROOT / "services" / "exfin-api"

# Community resource map (id, xml_root, rest_path, description_tr)
# Attribution: https://www.ykyazilim.com.tr/blog/logo-rest-resource
YK_RESOURCES: list[tuple[int, str, str, str]] = [
    (0, "ITEMS", "items", "Malzeme"),
    (1, "MATERIAL_SLIPS", "itemSlips", "Malzeme Fişi"),
    (2, "PURCHASE_SERVICES", "purchasedServices", "Alınan Hizmet Kartı"),
    (3, "SALES_ORDERS", "salesOrders", "Satış Sipariş"),
    (4, "PURCHASE_ORDERS", "purchaseOrders", "Alım Sipariş"),
    (5, "PURCHASE_DISCOUNTS", "purchaseDiscounts", "Alım İndirim Kartı"),
    (6, "PURCHASE_EXPENSES", "purchaseExpenses", "Alım masraf kartı"),
    (7, "SALES_DISCOUNTS", "salesDiscounts", "Satış İndirim Kartı"),
    (8, "SALES_EXPENSES", "salesExpenses", "Satış Masraf Kartı"),
    (9, "PURCHASE_PROMOTIONS", "purchasePromotions", "Alım Promosyon"),
    (10, "SALES_PROMOTIONS", "salesPromotions", "Satış Promosyon"),
    (11, "ITEM_PURCHASE_PRICE", "purchasedItemPrices", "Mal Alım Fiyat Kartı"),
    (12, "SERVICE_PURCHASE_PRICE", "purchasedServicePrices", "Hizmet Alım Fiyat Kartı"),
    (13, "ITEM_SALES_PRICE", "salesItemPrices", "Malzeme Satış Fiyatı"),
    (14, "SERVICE_SALES_PRICE", "salesServicePrices", "Hizmet Satış Fiyatı"),
    (15, "CLSALESMANS", "salesmen", "Satıcı-Cari Bağlantısı"),
    (16, "PURCHASE_DISPATCHES", "purchaseDispatches", "Alım İrsaliye"),
    (17, "SALES_DISPATCHES", "salesDispatches", "Satış İrsaliye"),
    (18, "PURCHASE_INVOICES", "purchaseInvoices", "Alım Fatura"),
    (19, "SALES_INVOICES", "salesInvoices", "Satış Fatura"),
    (20, "CQPN_TRANSFERS", "chequeAndPnotes", "Çek/Senet Devir"),
    (21, "CQPN_ROLLS", "chequeAndPnoteRolls", "Çek/Senet Bordrosu"),
    (22, "BANKS", "banks", "Banka Kartı"),
    (23, "BANK_ACCOUNTS", "bankAccounts", "Banka Hesap Kartı"),
    (24, "BANK_VOUCHERS", "bankSlips", "Banka Fişi"),
    (25, "GL_ACCOUNTS", "GLAccounts", "Muhasebe Hesap Kartı"),
    (26, "GL_VOUCHERS", "GLSlips", "Muhasebe Fişi"),
    (27, "OHP_ACCOUNTS", "overheadAccounts", "Masraf Merkezi"),
    (28, "SAFE_DEPOSITS", "safeDeposits", "Kasa Kartları"),
    (29, "SD_TRANSACTIONS", "safeDepositSlips", "Kasa İşlemleri"),
    (30, "AR_APS", "Arps", "Cari Kart"),
    (31, "ARP_VOUCHERS", "ArpSlips", "Cari Fiş"),
    (32, "PAYMENT_PLANS", "paymentPlans", "Ödeme Planı"),
    (33, "UNIT_SETS", "unitSets", "Birim Seti"),
    (34, "ARP_SHIPMENT_LOCATIONS", "ArpShipmentLocations", "Cari Sevkiyat Adresleri"),
    (35, "FIXED_ASSET_REGISTRY", "FARegistries", "Sabit Kıymet Kaydı"),
    (36, "ITEM_EXC", "itemMLDescriptions", "Malzeme Farklı Dil Açıklama"),
    (37, "ARAP_EXC", "ArpMLDescriptons", "Cari Farklı Dil Açıklama"),
    (38, "BANK_EXC", "bankMLDescriptions", "Banka Farklı Dil Açıklama"),
    (39, "GLAC_EXC", "GLAccountMLDescriptions", "Hesap Farklı Dil Açıklama"),
    (41, "ITEM_ALTERNATES", "itemAlternatives", "Alternatifler"),
    (42, "ITEM_BOM_ASGN", "itemBoms", "Malzeme Reçetesi"),
    (43, "SERIAL_LOT_RECORDS", "serialAndLotNumbers", "Seri Lot"),
    (44, "ITEM_CHARACTERISTICS", "itemCharacteristics", "Malzeme Özellikleri"),
    (45, "WSTCHARS", "characteristics", "İş İstasyonu Özellikleri"),
    (46, "WORKSTATS", "workstations", "İş İstasyonu"),
    (47, "WSTGROUPS", "workstationGroups", "İş İstasyonu Grubu"),
    (48, "EMPLOYEES", "employees", "Çalışan"),
    (49, "EMPGROUPS", "employeeGroups", "Çalışan Grupları"),
    (54, "BOMS", "Boms", "Ürün Reçetesi"),
    (55, "OPERATIONS", "operations", "Operasyonlar"),
    (56, "ROUTINGS", "productionRoutes", "Rota Tanımı"),
    (63, "SPE_CODES", "specialCodes", "Özel Kodlar"),
    (73, "COUNTRIES", "countries", "Ülke"),
    (74, "CITIES", "cities", "Şehir"),
    (85, "SALES_SERVICES", "soldServices", "Verilen Hizmet Kartı"),
    (90, "Projects", "projects", "Proje Kartı"),
    (93, "LOC_CODES", "locationCodes", "Stok Yeri Kodları"),
    (98, "DEMAND_FICHES", "demandSlips", "Talep"),
    (110, "MARKS", "itemBrands", "Marka Tanımları"),
    (129, "ITEMCHARSETS", "characteristicSets", "Malzeme Özellik Seti"),
    (130, "VARIANTS", "variants", "Malzeme Varyantları"),
]

# Full list length claimed by community (~143); we keep curated high-value + note remainder
YK_FULL_COUNT_CLAIM = 143


def build() -> dict:
    resources = []
    for rid, xml_root, path, desc in YK_RESOURCES:
        resources.append(
            {
                "id": rid,
                "rest_path": path,
                "xml_root": xml_root,
                "description_tr": desc,
                "typical_methods": ["GET", "POST", "PUT", "PATCH", "DELETE"],
                "path_pattern": f"/api/v1/{path}",
                "path_by_id": f"/api/v1/{path}/{{id}}",
                "query_params_known": [
                    "limit",
                    "offset",
                    "fields",
                    "sort",
                    "q",
                    "expand",
                    "ExpandLevel",
                    "withCount",
                    "count",
                ],
                "request_dto_fields": "unknown — runtime ExpandLevel=full / OpenAPI yok",
                "response_shape_hint": {
                    "list": "often { items: [], count?: number }",
                    "one": "resource object fields unknown without live call",
                },
                "evidence": "community_resource_map",
                "evidence_url": "https://www.ykyazilim.com.tr/blog/logo-rest-resource",
            }
        )

    catalog = {
        "title": "Logo REST / Tiger REST service catalog",
        "purpose": (
            "AI / admin metadata for Logo Objects REST Service — "
            "NOT primary for NL→SQL (MSSQL logo_* is). Separate channel like Object DLL."
        ),
        "policy": {
            "nl_to_sql": "Do not inject this catalog into report SQL prompts by default",
            "primary_read": "mssql",
            "logo_rest": "optional upstream / passthrough; MSSQL preferred for reports",
            "mssql_dml": False,
            "invented_endpoints": False,
        },
        "attribution": [
            {
                "layer": "exfin_proxy",
                "source": "services/exfin-api/app/clients/logo_rest.py + routers/logo_rest.py",
                "evidence": "repo_code",
            },
            {
                "layer": "auth_sample",
                "source": "Logo Polaris WMS HttpSample (Tiger Rest)",
                "url": "https://polaris.logo.com.tr/product/wms-platform/28eccaa0-b0cc-47af-a556-8fb274e06b7a",
                "evidence": "logo_polaris_sample",
            },
            {
                "layer": "resource_names",
                "source": "YK Yazılım — LOGO Rest Resource map",
                "url": "https://www.ykyazilim.com.tr/blog/logo-rest-resource",
                "evidence": "community_resource_map",
                "note": (
                    f"Haritada ~{YK_FULL_COUNT_CLAIM} kaynak id; bu catalog'da "
                    f"{len(resources)} yüksek değerli / sık kullanılan gömüldü. "
                    "Tam liste için kaynak URL."
                ),
            },
            {
                "layer": "client_pattern",
                "source": (
                    "Community Logo Objects REST clients (CRUD: "
                    "GET/POST/PUT/PATCH/DELETE /{resource})"
                ),
                "evidence": "community_client",
                "note": "Pattern inferred from public Tiger REST docs; no single OpenAPI in-repo",
            },
            {
                "layer": "schema_helper_external",
                "source": "canberkdoger Logo Tiger SQL helper (SQL schema API — REST resource değil)",
                "url": "https://logo.canberkdoger.com/llms.txt",
                "evidence": "community_schema_helper",
                "note": "SQL tablo şeması yardımcısı; Logo REST OpenAPI değil",
            },
        ],
        "upstream_service": {
            "product_names": [
                "Logo Objects REST Service",
                "Tiger REST",
                "GO / Wings REST (aynı aile — sürüm farkı olabilir)",
            ],
            "typical_base": "http://{host}:32001/api/v1",
            "base_url_env": "LOGO_REST_BASE_URL",
            "auth": {
                "pattern": "OAuth2 password grant + Bearer",
                "token_path": "POST /api/v1/token",
                "token_content_type": "application/x-www-form-urlencoded",
                "token_body_fields": [
                    "grant_type=password",
                    "username",
                    "password",
                    "firmno",
                ],
                "token_header": "Authorization: Basic {base64(clientId:clientSecret)}",
                "api_calls_header": "Authorization: Bearer {access_token}",
                "exfin_client_also_supports": [
                    "X-API-Key / Bearer LOGO_REST_API_KEY",
                    "HTTP Basic (LOGO_REST_USERNAME/PASSWORD)",
                    "X-Logo-Username header",
                ],
                "evidence": "logo_polaris_sample + repo_code",
            },
            "sql_query_sample": {
                "path": "GET /api/v1/queries/unsafe?tsql=...",
                "evidence": "logo_polaris_sample",
                "note": "Güvenlik riski; Exfin rapor yolu MSSQL SELECT tercih eder",
            },
            "verified_resource_examples": [
                {
                    "method": "GET",
                    "path": "/api/v1/items/{id}",
                    "evidence": "logo_polaris_sample",
                },
                {
                    "method": "GET",
                    "path": "/api/v1/Arps/{id}?ExpandLevel=full",
                    "evidence": "logo_polaris_sample",
                },
            ],
            "openapi_swagger_in_repo": False,
            "openapi_note": "Resmi OpenAPI bu repoda yok; canlı serviste /swagger olabilir (bilinmiyor)",
        },
        "exfin_proxy": {
            "prefix": "/api/v1/logo/rest",
            "evidence": "repo_code",
            "endpoints": [
                {
                    "method": "GET",
                    "path": "/api/v1/logo/rest/status",
                    "description": "configured, base_url, limiter, cache",
                },
                {
                    "method": "GET",
                    "path": "/api/v1/logo/rest/queries",
                    "upstream_probes": ["/queries", "/api/queries", "/v1/queries"],
                },
                {
                    "method": "POST",
                    "path": "/api/v1/logo/rest/execute",
                    "body": {"sql": "string", "firm_no?": "", "period?": ""},
                    "upstream_probes": [
                        "/execute",
                        "/api/execute",
                        "/v1/execute",
                        "/query/execute",
                    ],
                    "note": "Probe; 404 olabilir. Birincil rapor yolu MSSQL.",
                },
                {
                    "method": "GET",
                    "path": "/api/v1/logo/rest/metadata/tables",
                    "upstream_probes": [
                        "/metadata/tables",
                        "/api/metadata/tables",
                        "/tables",
                    ],
                },
                {
                    "method": "GET",
                    "path": "/api/v1/logo/rest/metadata/columns",
                    "upstream_probes": [
                        "/metadata/columns",
                        "/api/metadata/columns",
                        "/columns",
                    ],
                },
                {
                    "method": "GET",
                    "path": "/api/v1/logo/rest/companies",
                    "upstream_probes": [
                        "/companies",
                        "/api/companies",
                        "/firms",
                        "/metadata/firms",
                    ],
                },
                {
                    "method": "GET",
                    "path": "/api/v1/logo/rest/periods",
                    "upstream_probes": [
                        "/periods",
                        "/api/periods",
                        "/metadata/periods",
                    ],
                },
                {
                    "method": "POST",
                    "path": "/api/v1/logo/rest/proxy",
                    "body": {
                        "method": "GET|POST|...",
                        "path": "/relative",
                        "body?": {},
                        "query?": {},
                        "headers?": {},
                    },
                },
                {
                    "method": "*",
                    "path": "/api/v1/logo/rest/passthrough/{full_path}",
                    "description": "Catch-all forward to LOGO_REST_BASE_URL",
                },
                {
                    "method": "POST",
                    "path": "/api/v1/logo/rest/cache/clear",
                },
                {
                    "method": "GET",
                    "path": "/api/v1/logo/rest/schema",
                    "description": "This catalog (metadata; no upstream call)",
                },
            ],
            "aliases": [
                "GET /api/v1/logo/queries",
                "POST /api/v1/logo/execute",
            ],
            "frontend_direct": {
                "file": "src/lib/logo-rest-client.ts",
                "env": "VITE_LOGO_REST_URL",
                "paths": ["/queries", "/execute", "/metadata/tables"],
            },
        },
        "crud_pattern": {
            "evidence": "community_client",
            "evidence_urls": [
                "https://www.ykyazilim.com.tr/blog/logo-rest-resource",
                "https://logo.canberkdoger.com/rest-api",
            ],
            "operations": [
                {"op": "list", "http": "GET /{resource}"},
                {"op": "get", "http": "GET /{resource}/{id}"},
                {"op": "create", "http": "POST /{resource}"},
                {"op": "update", "http": "PUT /{resource}/{id}"},
                {"op": "patch", "http": "PATCH /{resource}/{id}"},
                {"op": "delete", "http": "DELETE /{resource}/{id}"},
            ],
            "note": "Sürüm/tenant'a göre yetki ve alanlar değişir; canlı doğrula",
        },
        "resources": resources,
        "resources_stats": {
            "embedded": len(resources),
            "community_map_claimed_total": YK_FULL_COUNT_CLAIM,
            "dto_fields": "not invented — unknown without live OpenAPI",
        },
        "netopenx_managers_hint": {
            "file": "db/seed/logo_schema/schema_map_netopenx.json",
            "managers": [
                "ARPsManager",
                "ItemsManager",
                "ItemSlipsManager",
                "GLAccountsManager",
                "SafeDepositsManager",
                "QueryManager",
                "CompaniesManager",
            ],
            "note": "Object/NetOpenX manager isimleri; REST path ile birebir değil",
        },
        "unknowns": [
            {
                "item": "Official OpenAPI/Swagger URL for customer REST install",
                "status": "unknown",
                "hint": "Check live host :32001/swagger or vendor docs",
            },
            {
                "item": "Per-resource DTO field lists",
                "status": "stub",
                "hint": "GET with ExpandLevel=full on authorized tenant",
            },
            {
                "item": "Exact /S/ legacy path family",
                "status": "unknown",
                "hint": "Not evidenced in Exfin repo; do not invent",
            },
        ],
        "endpoints_meta": {
            "exfin_schema": "GET /api/v1/logo/rest/schema",
            "auth_gateway": "GET /logo/rest-schema",
        },
    }
    return catalog


def main() -> int:
    cat = build()
    text = json.dumps(cat, ensure_ascii=False, indent=2) + "\n"
    outs = [
        API / "config" / "logo-rest" / "logo_rest_catalog.json",
        ROOT / "db" / "seed" / "logo_rest" / "logo_rest_catalog.json",
    ]
    for out in outs:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")
        print(f"Wrote {out.relative_to(ROOT)}")
    print(
        "resources_embedded=",
        cat["resources_stats"]["embedded"],
        "exfin_proxy_endpoints=",
        len(cat["exfin_proxy"]["endpoints"]),
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
