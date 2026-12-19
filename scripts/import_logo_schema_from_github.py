#!/usr/bin/env python3
"""
ugurozpinar/Logo — Tablo Açıklamaları → Exfin seed/SQL + JSON catalog.

Kaynak:
  https://github.com/ugurozpinar/Logo/blob/master/Tablo%20A%C3%A7%C4%B1klamalar%C4%B1/README.md
  + LG_ITEMS / LG_STLINE kolon README'leri (repo'da detaylı kolon olanlar)

Çıktılar:
  db/seed/logo_schema/010_ugurozpinar_full_tables.sql
  db/seed/logo_schema/logo_schema_catalog.json
  db/seed/logo_schema/clfline_trcode_map.json

Attribution korunur. Canlı Postgres gerekmez.
"""

from __future__ import annotations

import json
import re
import ssl
import sys
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "db" / "seed" / "logo_schema"
EXISTING_SEED = OUT_DIR / "001_tables_columns.sql"

RAW_BASE = "https://raw.githubusercontent.com/ugurozpinar/Logo/master"
TABLE_README = f"{RAW_BASE}/Tablo%20A%C3%A7%C4%B1klamalar%C4%B1/README.md"
COLUMN_READMES = {
    "LG_ITEMS": f"{RAW_BASE}/Tablo%20A%C3%A7%C4%B1klamalar%C4%B1/LG_ITEMS/README.md",
    "LG_STLINE": f"{RAW_BASE}/Tablo%20A%C3%A7%C4%B1klamalar%C4%B1/LG_STLINE/README.md",
}

SOURCE_ATTR = (
    "ugurozpinar/Logo Tablo Açıklamaları "
    "(https://github.com/ugurozpinar/Logo)"
)

# Suffix → module (heuristic from Logo naming + mevcut seed)
MODULE_BY_SUFFIX: dict[str, str] = {
    "CLCARD": "cari",
    "CLINTEL": "cari",
    "CLFICHE": "cari",
    "CLFLINE": "cari",
    "CLRNUMS": "cari",
    "CLTOTFIL": "cari",
    "SHIPINFO": "cari",
    "SLSCLREL": "cari",
    "BNCARD": "banka",
    "BANKACC": "banka",
    "BNFICHE": "banka",
    "BNFLINE": "banka",
    "BNTOTFIL": "banka",
    "KSCARD": "kasa",
    "KSLINES": "kasa",
    "CSHTOTS": "kasa",
    "CSROLL": "cek",
    "CSCARD": "cek",
    "CSTRANS": "cek",
    "ITEMS": "stok",
    "STFICHE": "stok",
    "STLINE": "stok",
    "STINVENS": "stok",
    "STINVTOT": "stok",
    "UNITSETF": "stok",
    "UNITSETL": "stok",
    "UNITSETC": "stok",
    "UNITBARCODE": "stok",
    "INVDEF": "stok",
    "ITEMSUBS": "stok",
    "ITMUNITA": "stok",
    "ITMCLSAS": "stok",
    "ITMBOMAS": "stok",
    "ITMFACTP": "stok",
    "ITMWSDEF": "stok",
    "ITMWSTOT": "stok",
    "LOCATION": "stok",
    "SERILOTN": "stok",
    "SLTRANS": "stok",
    "STCOMPLN": "stok",
    "SUPPASGN": "stok",
    "CHARASGN": "stok",
    "CHARCODE": "stok",
    "CHARVAL": "stok",
    "SELCHVAL": "stok",
    "INVOICE": "fatura",
    "PRODUCER": "fatura",
    "ORFICHE": "siparis",
    "ORFLINE": "siparis",
    "PAYTRANS": "finans",
    "PAYPLANS": "finans",
    "PAYLINES": "finans",
    "ASCOND": "finans",
    "EMCENTER": "muhasebe",
    "EMFICHE": "muhasebe",
    "EMFLINE": "muhasebe",
    "EMUHACC": "muhasebe",
    "EMUHTOT": "muhasebe",
    "ACCCODES": "muhasebe",
    "CRDACREF": "muhasebe",
    "BOMASTER": "uretim",
    "BOMLINE": "uretim",
    "BOLINE": "uretim",
    "BOMREVSN": "uretim",
    "COPRDBOM": "uretim",
    "DISPLINE": "uretim",
    "DISTLINE": "uretim",
    "DISTTEMP": "uretim",
    "PRODORD": "uretim",
    "WORKORD": "uretim",
    "WORKSTAT": "uretim",
    "ROUTING": "uretim",
    "RTNGLINE": "uretim",
    "OPERTION": "uretim",
    "OPRTREQ": "uretim",
    "OPATTASG": "uretim",
    "PRVOPASG": "uretim",
    "LNOPASGN": "uretim",
    "LABORREQ": "uretim",
    "TOOLREQ": "uretim",
    "OCCUPATN": "uretim",
    "PEGGING": "uretim",
    "ENGCLINE": "uretim",
    "PRDCOST": "uretim",
    "WSATTASG": "uretim",
    "WSATTVAS": "uretim",
    "WSCHCODE": "uretim",
    "WSCHVAL": "uretim",
    "WSGRPASS": "uretim",
    "WSGRPF": "uretim",
    "DECARDS": "demirbas",
    "FAREGIST": "demirbas",
    "FAYEAR": "demirbas",
    "SRVCARD": "hizmet",
    "SRVUNITA": "hizmet",
    "SRVNUMS": "hizmet",
    "SRVTOT": "hizmet",
    "PRCLIST": "fiyat",
    "PRCARDS": "fiyat",
    "SLSMAN": "satis",
    "TARGETS": "satis",
    "ROUTE": "satis",
    "ROUTETRS": "satis",
    "SPECODES": "sistem",
    "TRANSAC": "sistem",
    "FOLDER": "sistem",
    "PERDOC": "sistem",
    "FIRMDOC": "sistem",
    "LOGREP": "sistem",
    "TRGPAR": "sistem",
    "LNGEXCSETS": "sistem",
    "EMPLOYEE": "ik",
    "EMPGROUP": "ik",
    "EMGRPASS": "ik",
    "QASGN": "kalite",
    "QCLVAL": "kalite",
    "QCSET": "kalite",
    "QCSLINE": "kalite",
    "SLQCASGN": "kalite",
}

MODULE_BY_L_PREFIX: dict[str, str] = {
    "L_CAPIDEF": "sistem",
    "L_CAPIWHOUSE": "stok",
    "L_CAPIFIRM": "sistem",
    "L_CDBTMP": "sistem",
    "L_CITY": "sistem",
    "L_COUNTRY": "sistem",
    "L_DAILYEXCHANGES": "sistem",
    "L_GOUSERS": "sistem",
    "L_LDOCNUM": "sistem",
    "L_NET": "sistem",
    "L_POSTCODE": "sistem",
    "L_SHPAGENT": "lojistik",
    "L_SHPTYPES": "lojistik",
    "L_TRADGRP": "finans",
    "L_CURRENCYLIST": "sistem",
}

# Mevcut seed'deki ek tablolar (GitHub listesinde yok ama NetOpenX / rapor yüzeyi)
EXTRA_CURATED: list[dict[str, Any]] = [
    {
        "name": "LV_STINVTOT",
        "module": "stok",
        "description_tr": "Ambar bazlı stok toplamları (view)",
        "is_period_table": True,
        "firm_period_pattern": "LV_{firm}_{period}_STINVTOT",
        "source": "exfin_curated",
    },
    {
        "name": "LG_UNITBARCODE",
        "module": "stok",
        "description_tr": "Birim barkodları",
        "is_period_table": False,
        "firm_period_pattern": "LG_{firm}_UNITBARCODE",
        "source": "exfin_curated",
    },
    {
        "name": "LG_SHIPINFO",
        "module": "cari",
        "description_tr": "Sevkiyat / teslimat adresleri",
        "is_period_table": False,
        "firm_period_pattern": "LG_{firm}_SHIPINFO",
        "source": "exfin_curated",
    },
    {
        "name": "L_CAPIWHOUSE",
        "module": "stok",
        "description_tr": "Ambar tanımları (firma bağımsız)",
        "is_period_table": False,
        "firm_period_pattern": "L_CAPIWHOUSE",
        "source": "exfin_curated",
    },
    {
        "name": "L_CAPIFIRM",
        "module": "sistem",
        "description_tr": "Firma tanımları",
        "is_period_table": False,
        "firm_period_pattern": "L_CAPIFIRM",
        "source": "exfin_curated",
    },
    {
        "name": "LG_WORKORD",
        "module": "uretim",
        "description_tr": "Üretim emirleri (WORKORD)",
        "is_period_table": True,
        "firm_period_pattern": "LG_{firm}_{period}_WORKORD",
        "source": "exfin_curated",
    },
    {
        "name": "LG_BOLINE",
        "module": "uretim",
        "description_tr": "Ürün reçete satırları (BOLINE)",
        "is_period_table": False,
        "firm_period_pattern": "LG_{firm}_BOLINE",
        "source": "exfin_curated",
    },
]


def fetch(url: str) -> str:
    ctx = ssl.create_default_context()
    req = urllib.request.Request(url, headers={"User-Agent": "ExfinInsight-schema-import/1.0"})
    with urllib.request.urlopen(req, context=ctx, timeout=60) as resp:
        return resp.read().decode("utf-8", errors="replace")


def sql_escape(s: str) -> str:
    return (s or "").replace("'", "''").replace("\n", " ").replace("\r", " ").strip()


def map_field_type(ft: str, size: str) -> str:
    ft_l = (ft or "").strip().lower()
    try:
        sz = int(str(size).strip())
    except ValueError:
        sz = 0
    if ft_l in {"longint", "long"}:
        return "int"
    if ft_l in {"integer", "int"}:
        return "smallint" if sz and sz <= 2 else "int"
    if ft_l in {"byte", "boolean"}:
        return "tinyint"
    if ft_l in {"double", "float", "real"}:
        return "float"
    if ft_l in {"zstring", "string", "char"}:
        return f"varchar({sz})" if sz else "varchar"
    if ft_l in {"date", "datetime"}:
        return "datetime"
    return ft or "unknown"


def infer_module(canonical: str) -> str:
    if canonical in MODULE_BY_L_PREFIX:
        return MODULE_BY_L_PREFIX[canonical]
    if canonical.startswith("L_RPFILTS") or canonical.startswith("L_RPLAYS"):
        return "sistem"
    # strip LG_ / LV_
    body = canonical
    for pref in ("LG_", "LV_", "L_"):
        if body.startswith(pref):
            body = body[len(pref) :]
            break
    # longest suffix match
    best = ""
    for suf, mod in MODULE_BY_SUFFIX.items():
        if body == suf or body.endswith("_" + suf) or body.endswith(suf):
            if len(suf) > len(best):
                best = suf
                mod_hit = mod
    if best:
        return mod_hit  # type: ignore[name-defined]
    return "genel"


def _split_pipe_row(line: str) -> list[str]:
    """Split a pipe-separated row (with or without leading/trailing |)."""
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [p.strip() for p in s.split("|")]


def parse_table_rows(md: str) -> list[dict[str, Any]]:
    """Parse 'Logo Tablo İsimleri' pipe table (GitHub uses NAME|DESC without outer pipes)."""
    rows: list[dict[str, Any]] = []
    in_table = False
    for line in md.splitlines():
        if "Logo Tablo İsimleri" in line:
            in_table = True
            continue
        if not in_table:
            continue
        s = line.strip()
        if not s:
            if rows:
                break
            continue
        if s.startswith("## "):
            break
        if "|" not in s:
            if rows:
                break
            continue
        if "Tablo adı" in s or s.startswith("-----") or re.match(r"^[-|:\s]+$", s):
            continue
        parts = _split_pipe_row(s)
        if len(parts) < 2:
            continue
        raw_name, desc = parts[0], parts[1]
        raw_name = raw_name.replace("\\_", "_").replace("*", "").strip()
        desc = re.sub(r"\s+", " ", desc).strip()
        if not raw_name or raw_name.lower().startswith("tablo"):
            continue
        # Skip report filter template placeholders with XXX noise but keep base
        if "XXX" in raw_name and raw_name.startswith("L_RPFILTS"):
            canonical = "L_RPFILTS"
            is_period = False
            pattern = "L_RPFILTS{firm}"
        elif "XXX" in raw_name and raw_name.startswith("L_RPLAYS"):
            canonical = "L_RPLAYS"
            is_period = False
            pattern = "L_RPLAYS_{firm}"
        elif raw_name.startswith("LG_XXX_XX_"):
            suffix = raw_name[len("LG_XXX_XX_") :]
            canonical = f"LG_{suffix}"
            is_period = True
            pattern = f"LG_{{firm}}_{{period}}_{suffix}"
        elif raw_name.startswith("LG_XXX_"):
            suffix = raw_name[len("LG_XXX_") :]
            canonical = f"LG_{suffix}"
            is_period = False
            pattern = f"LG_{{firm}}_{suffix}"
        elif raw_name.startswith("L_"):
            canonical = raw_name.replace("XXX", "").rstrip("_")
            # normalize L_RPLAYS__ → L_RPLAYS
            canonical = re.sub(r"_+$", "", canonical)
            is_period = False
            pattern = canonical
        else:
            canonical = raw_name
            is_period = "_XX_" in raw_name
            pattern = canonical

        # BOMLINE in GitHub = BOMLINE; seed also has BOLINE alias
        rows.append(
            {
                "name": canonical,
                "module": infer_module(canonical),
                "description_tr": desc,
                "is_period_table": is_period,
                "firm_period_pattern": pattern,
                "source": "ugurozpinar/Logo",
                "raw_pattern": raw_name,
            }
        )
    return rows


def parse_trcode_map(md: str) -> list[dict[str, Any]]:
    """Parse CLFLINE TRCODE|MODULENR|Ad section (pipe rows, optional outer |)."""
    out: list[dict[str, Any]] = []
    in_sec = False
    for line in md.splitlines():
        if "CLFLINE" in line and "TRCODE" in line:
            in_sec = True
            continue
        if in_sec and line.startswith("## ") and "CLFLINE" not in line:
            break
        if not in_sec:
            continue
        s = line.strip()
        if not s or "|" not in s:
            continue
        if "TRCODE" in s or s.startswith("-----") or re.match(r"^[-|:\s]+$", s):
            continue
        parts = _split_pipe_row(s)
        if len(parts) < 3:
            continue
        try:
            trcode = int(parts[0])
            modulenr = int(parts[1])
        except ValueError:
            continue
        out.append(
            {
                "trcode": trcode,
                "modulenr": modulenr,
                "name_tr": parts[2],
                "table": "LG_CLFLINE",
                "source": "ugurozpinar/Logo",
            }
        )
    return out


def parse_column_readme(md: str, table_name: str) -> list[dict[str, Any]]:
    cols: list[dict[str, Any]] = []
    for line in md.splitlines():
        if not line.strip().startswith("|"):
            continue
        if "Field Name" in line or "-----" in line or "---|" in line:
            continue
        parts = [p.strip() for p in line.strip().strip("|").split("|")]
        if len(parts) < 5:
            continue
        name, ftype, fsize, _off, expr = parts[0], parts[1], parts[2], parts[3], parts[4]
        name = name.strip()
        if not name or not re.match(r"^[A-Z][A-Z0-9_]*$", name):
            continue
        expr_tr = re.sub(r"\s+", " ", expr).strip()
        # keep English expression; seed description_tr may be EN from source — OK for memory
        is_pk = name == "LOGICALREF"
        is_fk = name.endswith("REF") and name != "LOGICALREF"
        cols.append(
            {
                "table_name": table_name,
                "column_name": name,
                "data_type": map_field_type(ftype, fsize),
                "is_pk": is_pk,
                "is_fk": is_fk,
                "description_tr": expr_tr[:500],
                "source": "ugurozpinar/Logo",
            }
        )
    return cols


def parse_existing_seed(path: Path) -> tuple[dict[str, dict], list[dict], list[dict]]:
    """Parse curated columns/relations from 001 seed."""
    text = path.read_text(encoding="utf-8") if path.exists() else ""
    tables: dict[str, dict] = {}
    columns: list[dict] = []
    relations: list[dict] = []

    # tables
    m = re.search(
        r"INSERT INTO logo_tables.*?VALUES\s*(.*?)\s*ON CONFLICT",
        text,
        re.S | re.I,
    )
    if m:
        for row in re.finditer(
            r"\('([^']+)',\s*'([^']*)',\s*'((?:\\'|[^'])*)',\s*'([^']*)',\s*(true|false),\s*(\d+)\)",
            m.group(1),
            re.I,
        ):
            name, module, desc, pattern, period, sort = row.groups()
            tables[name] = {
                "name": name,
                "module": module,
                "description_tr": desc.replace("\\'", "'"),
                "firm_period_pattern": pattern,
                "is_period_table": period.lower() == "true",
                "sort_order": int(sort),
                "source": "exfin_curated",
            }

    m2 = re.search(
        r"INSERT INTO logo_columns.*?VALUES\s*(.*?)\s*ON CONFLICT",
        text,
        re.S | re.I,
    )
    if m2:
        for row in re.finditer(
            r"\('([^']+)',\s*'([^']+)',\s*'([^']*)',\s*(true|false),\s*(true|false),\s*'((?:\\'|[^'])*)'\)",
            m2.group(1),
            re.I,
        ):
            t, c, dt, pk, fk, desc = row.groups()
            columns.append(
                {
                    "table_name": t,
                    "column_name": c,
                    "data_type": dt,
                    "is_pk": pk.lower() == "true",
                    "is_fk": fk.lower() == "true",
                    "description_tr": desc.replace("\\'", "'"),
                    "source": "exfin_curated",
                }
            )

    m3 = re.search(
        r"INSERT INTO logo_relations.*?VALUES\s*(.*?);",
        text,
        re.S | re.I,
    )
    if m3:
        for row in re.finditer(
            r"\('([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']*)',\s*'((?:\\'|[^'])*)'\)",
            m3.group(1),
            re.I,
        ):
            ft, fc, tt, tc, rt, desc = row.groups()
            relations.append(
                {
                    "from_table": ft,
                    "from_column": fc,
                    "to_table": tt,
                    "to_column": tc,
                    "relation_type": rt,
                    "description_tr": desc.replace("\\'", "'"),
                }
            )
    return tables, columns, relations


def merge_tables(
    github: list[dict[str, Any]],
    curated: dict[str, dict],
) -> list[dict[str, Any]]:
    by_name: dict[str, dict[str, Any]] = {}
    sort = 10
    for t in github:
        t = dict(t)
        t["sort_order"] = sort
        sort += 10
        by_name[t["name"]] = t

    for t in EXTRA_CURATED:
        if t["name"] not in by_name:
            t = dict(t)
            t["sort_order"] = sort
            sort += 10
            by_name[t["name"]] = t

    # Prefer curated TR description / pattern when present
    for name, c in curated.items():
        if name in by_name:
            # keep github desc if curated is shorter/generic; else prefer curated TR
            if c.get("description_tr"):
                by_name[name]["description_tr"] = c["description_tr"]
            if c.get("module"):
                by_name[name]["module"] = c["module"]
            if c.get("firm_period_pattern"):
                by_name[name]["firm_period_pattern"] = c["firm_period_pattern"]
            if "is_period_table" in c:
                by_name[name]["is_period_table"] = c["is_period_table"]
            by_name[name]["sort_order"] = c.get("sort_order", by_name[name]["sort_order"])
            by_name[name]["merged_from"] = "github+curated"
        else:
            c = dict(c)
            by_name[name] = c

    return sorted(by_name.values(), key=lambda x: (x.get("sort_order", 9999), x["name"]))


def merge_columns(
    github_cols: list[dict[str, Any]],
    curated_cols: list[dict[str, Any]],
    table_names: set[str],
) -> list[dict[str, Any]]:
    """GitHub ITEMS/STLINE wins for those tables; curated for others; LOGICALREF stub for rest."""
    by_key: dict[tuple[str, str], dict] = {}

    for c in curated_cols:
        if c["table_name"] not in table_names:
            continue
        by_key[(c["table_name"], c["column_name"])] = c

    for c in github_cols:
        key = (c["table_name"], c["column_name"])
        # GitHub detailed columns override curated for ITEMS/STLINE
        by_key[key] = c

    # Ensure LOGICALREF for every table that has no columns yet
    covered = {t for (t, _) in by_key}
    for t in sorted(table_names):
        if t not in covered:
            by_key[(t, "LOGICALREF")] = {
                "table_name": t,
                "column_name": "LOGICALREF",
                "data_type": "int",
                "is_pk": True,
                "is_fk": False,
                "description_tr": "Tekil kimlik (kaynakta kolon listesi yok; stub)",
                "source": "stub",
            }

    return sorted(by_key.values(), key=lambda x: (x["table_name"], x["column_name"]))


def emit_sql(
    tables: list[dict[str, Any]],
    columns: list[dict[str, Any]],
    relations: list[dict[str, Any]],
) -> str:
    lines: list[str] = [
        "-- Auto-generated by scripts/import_logo_schema_from_github.py",
        f"-- Attribution: {SOURCE_ATTR}",
        "-- Structure only — no ERP row data. Do not invent MSSQL DML.",
        "",
        "INSERT INTO logo_tables (name, module, description_tr, firm_period_pattern, is_period_table, sort_order) VALUES",
    ]
    tvals = []
    for t in tables:
        tvals.append(
            "  ('{name}', '{module}', '{desc}', '{pattern}', {period}, {sort})".format(
                name=sql_escape(t["name"]),
                module=sql_escape(t.get("module") or "genel"),
                desc=sql_escape(t.get("description_tr") or t["name"]),
                pattern=sql_escape(t.get("firm_period_pattern") or t["name"]),
                period="true" if t.get("is_period_table") else "false",
                sort=int(t.get("sort_order") or 0),
            )
        )
    lines.append(",\n".join(tvals))
    lines.append(
        "ON CONFLICT (name) DO UPDATE SET\n"
        "  module = EXCLUDED.module,\n"
        "  description_tr = EXCLUDED.description_tr,\n"
        "  firm_period_pattern = EXCLUDED.firm_period_pattern,\n"
        "  is_period_table = EXCLUDED.is_period_table,\n"
        "  sort_order = EXCLUDED.sort_order,\n"
        "  updated_at = NOW();\n"
    )

    lines.append(
        "INSERT INTO logo_columns (table_name, column_name, data_type, is_pk, is_fk, description_tr) VALUES"
    )
    cvals = []
    for c in columns:
        cvals.append(
            "  ('{t}', '{c}', '{dt}', {pk}, {fk}, '{desc}')".format(
                t=sql_escape(c["table_name"]),
                c=sql_escape(c["column_name"]),
                dt=sql_escape(c.get("data_type") or ""),
                pk="true" if c.get("is_pk") else "false",
                fk="true" if c.get("is_fk") else "false",
                desc=sql_escape(c.get("description_tr") or "")[:480],
            )
        )
    lines.append(",\n".join(cvals))
    lines.append(
        "ON CONFLICT (table_name, column_name) DO UPDATE SET\n"
        "  data_type = EXCLUDED.data_type,\n"
        "  is_pk = EXCLUDED.is_pk,\n"
        "  is_fk = EXCLUDED.is_fk,\n"
        "  description_tr = EXCLUDED.description_tr;\n"
    )

    # Relations: only those whose tables exist
    tset = {t["name"] for t in tables}
    rels = [r for r in relations if r["from_table"] in tset and r["to_table"] in tset]
    if rels:
        lines.append(
            "-- Relations (curated; only if both tables present)\n"
            "INSERT INTO logo_relations (from_table, from_column, to_table, to_column, relation_type, description_tr)\n"
            "SELECT v.from_table, v.from_column, v.to_table, v.to_column, v.relation_type, v.description_tr\n"
            "FROM (VALUES"
        )
        rvals = []
        for r in rels:
            rvals.append(
                "  ('{ft}', '{fc}', '{tt}', '{tc}', '{rt}', '{desc}')".format(
                    ft=sql_escape(r["from_table"]),
                    fc=sql_escape(r["from_column"]),
                    tt=sql_escape(r["to_table"]),
                    tc=sql_escape(r["to_column"]),
                    rt=sql_escape(r.get("relation_type") or "many_to_one"),
                    desc=sql_escape(r.get("description_tr") or ""),
                )
            )
        lines.append(",\n".join(rvals))
        lines.append(
            ") AS v(from_table, from_column, to_table, to_column, relation_type, description_tr)\n"
            "WHERE NOT EXISTS (\n"
            "  SELECT 1 FROM logo_relations r\n"
            "  WHERE r.from_table = v.from_table AND r.from_column = v.from_column\n"
            "    AND r.to_table = v.to_table AND r.to_column = v.to_column\n"
            ");\n"
        )
    return "\n".join(lines) + "\n"


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print("Fetching table README…", flush=True)
    table_md = fetch(TABLE_README)
    github_tables = parse_table_rows(table_md)
    trcodes = parse_trcode_map(table_md)
    print(f"  GitHub tables: {len(github_tables)}", flush=True)
    print(f"  CLFLINE TRCODE rows: {len(trcodes)}", flush=True)

    github_cols: list[dict[str, Any]] = []
    for tname, url in COLUMN_READMES.items():
        print(f"Fetching columns for {tname}…", flush=True)
        md = fetch(url)
        cols = parse_column_readme(md, tname)
        print(f"  {tname}: {len(cols)} columns", flush=True)
        github_cols.extend(cols)

    curated_tables, curated_cols, relations = parse_existing_seed(EXISTING_SEED)
    print(
        f"Existing seed: {len(curated_tables)} tables, {len(curated_cols)} columns, "
        f"{len(relations)} relations",
        flush=True,
    )

    tables = merge_tables(github_tables, curated_tables)
    table_names = {t["name"] for t in tables}
    columns = merge_columns(github_cols, curated_cols, table_names)

    sql_path = OUT_DIR / "010_ugurozpinar_full_tables.sql"
    sql_path.write_text(emit_sql(tables, columns, relations), encoding="utf-8")

    catalog = {
        "title": "LOGO Tiger/GO schema memory (full import)",
        "attribution": SOURCE_ATTR,
        "attribution_url": (
            "https://github.com/ugurozpinar/Logo/blob/master/"
            "Tablo%20A%C3%A7%C4%B1klamalar%C4%B1/README.md"
        ),
        "notes": [
            "Primary NL→SQL memory = logo_tables / logo_columns (Postgres seed).",
            "Object DLL catalog is separate — not primary for report SQL.",
            "Column detail from GitHub currently covers LG_ITEMS and LG_STLINE fully; "
            "other tables keep curated columns or LOGICALREF stub.",
            "Firm/period: LG_{FirmNo}_* kart; LG_{FirmNo}_{Period}_* hareket.",
        ],
        "stats": {
            "tables": len(tables),
            "columns": len(columns),
            "relations": len(relations),
            "github_tables": len(github_tables),
            "github_detailed_column_tables": sorted(COLUMN_READMES.keys()),
        },
        "tables": tables,
        "columns": columns,
        "relations": relations,
    }
    cat_path = OUT_DIR / "logo_schema_catalog.json"
    cat_path.write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    tr_path = OUT_DIR / "clfline_trcode_map.json"
    tr_path.write_text(
        json.dumps(
            {
                "title": "LG_CLFLINE TRCODE / MODULENR map",
                "attribution": SOURCE_ATTR,
                "rows": trcodes,
            },
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    print("---")
    print(f"Wrote {sql_path.relative_to(ROOT)}")
    print(f"Wrote {cat_path.relative_to(ROOT)}")
    print(f"Wrote {tr_path.relative_to(ROOT)}")
    print(
        f"Totals: tables {len(curated_tables)} → {len(tables)}, "
        f"columns {len(curated_cols)} → {len(columns)}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
