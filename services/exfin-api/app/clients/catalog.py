"""
Sorgu HAVUZU (source of truth).

Öncelik: Postgres `logo_query_catalog` → yoksa `config/queries/` YAML/SQL/JSON.

Çalıştırma yolu (run): YALNIZCA MSSQL (+ query cache).
Logo Object bu modüle HİÇ bağlanmaz — Object meşgul edilmez.
"""

from __future__ import annotations

import json
import logging
import re
from pathlib import Path
from typing import Any, Optional

import yaml

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)

# FirmNo / Period placeholder'ları (Logo LG_XXX_XX_* naming)
_PLACEHOLDER_FIRM = re.compile(
    r"\{FirmNo\}|\{firm_no\}|\{FIRM_NO\}|@FirmNo|@firm_no",
    re.IGNORECASE,
)
_PLACEHOLDER_PERIOD = re.compile(
    r"\{Period\}|\{period\}|\{PERIOD\}|@Period|@period",
    re.IGNORECASE,
)
_PLACEHOLDER_DATE_START = re.compile(
    r"@BaslangicTarihi|\{BaslangicTarihi\}|\{date_from\}|@date_from",
    re.IGNORECASE,
)
_PLACEHOLDER_DATE_END = re.compile(
    r"@BitisTarihi|\{BitisTarihi\}|\{date_to\}|@date_to",
    re.IGNORECASE,
)


def pad_firm_no(firm_no: str) -> str:
    s = str(firm_no or "001").strip()
    if s.isdigit():
        return s.zfill(3)
    return s


def pad_period(period: str) -> str:
    s = str(period or "01").strip()
    if s.isdigit():
        return s.zfill(2)
    return s


def render_sql_template(
    template: str,
    *,
    firm_no: str,
    period: str,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    extra: Optional[dict[str, Any]] = None,
) -> str:
    """Havuz şablonunu FirmNo/Period/tarih ile doldurur (Object yok)."""
    firm = pad_firm_no(firm_no)
    per = pad_period(period)
    sql = template or ""
    sql = _PLACEHOLDER_FIRM.sub(firm, sql)
    sql = _PLACEHOLDER_PERIOD.sub(per, sql)
    if date_from:
        sql = _PLACEHOLDER_DATE_START.sub(f"'{date_from}'", sql)
    if date_to:
        sql = _PLACEHOLDER_DATE_END.sub(f"'{date_to}'", sql)
    if extra:
        for key, val in extra.items():
            if val is None:
                continue
            sql = sql.replace("{" + str(key) + "}", str(val))
            sql = sql.replace("@" + str(key), str(val) if not isinstance(val, str) else f"'{val}'")
    return sql.strip()


class CatalogService:
    """Sorgu havuzu — Object bağımsız."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()

    async def list_queries(self) -> dict[str, Any]:
        """Havuz listesi — YAML/file SoT; Postgres varsa birleşir, aynı id’de dosya kazanır."""
        local = self._from_files()
        pg = await self._from_postgres()
        if pg is None:
            return {
                "source": "local_files",
                "pool": True,
                "runtime": "mssql_only",
                "logo_object": False,
                "count": len(local),
                "data": local,
            }
        by_id: dict[str, dict[str, Any]] = {}
        for row in pg:
            if isinstance(row, dict) and row.get("id"):
                by_id[str(row["id"])] = row
        for row in local:
            if isinstance(row, dict) and row.get("id"):
                by_id[str(row["id"])] = row  # pool_*.yaml ezer
        merged = list(by_id.values())
        return {
            "source": "yaml_over_postgres" if local else "postgres_memory",
            "pool": True,
            "runtime": "mssql_only",
            "logo_object": False,
            "count": len(merged),
            "data": merged,
        }

    async def get_query(self, query_id: str) -> Optional[dict[str, Any]]:
        listing = await self.list_queries()
        items = listing.get("data") or []
        needle = str(query_id).strip()
        for row in items:
            if not isinstance(row, dict):
                continue
            rid = str(row.get("id") or "")
            code = str(row.get("code") or "")
            if rid == needle or code == needle or rid.lower() == needle.lower() or code.lower() == needle.lower():
                return row
        return None

    def render(
        self,
        item: dict[str, Any],
        *,
        firm_no: str,
        period: str,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        params: Optional[dict[str, Any]] = None,
    ) -> str:
        template = item.get("sql_template") or item.get("sql") or ""
        return render_sql_template(
            str(template),
            firm_no=firm_no,
            period=period,
            date_from=date_from,
            date_to=date_to,
            extra=params,
        )

    async def _from_postgres(self) -> Optional[list[dict[str, Any]]]:
        url = self.settings.pg_url
        if not url:
            return None
        try:
            import asyncpg  # type: ignore
        except ImportError:
            logger.debug("asyncpg not installed; skip postgres catalog")
            return None
        try:
            conn = await asyncpg.connect(url)
            try:
                rows = await conn.fetch(
                    """
                    SELECT id, code, name, category, subcategory, table_name,
                           description_tr, sql_template, parameters
                    FROM logo_query_catalog
                    ORDER BY category, code
                    """
                )
                out: list[dict[str, Any]] = []
                for r in rows:
                    d = dict(r)
                    # asyncpg may return JSON as str/dict
                    params = d.get("parameters")
                    if isinstance(params, str):
                        try:
                            d["parameters"] = json.loads(params)
                        except json.JSONDecodeError:
                            pass
                    out.append(d)
                return out
            finally:
                await conn.close()
        except Exception as e:
            logger.warning("Postgres catalog unavailable: %s", e)
            return None

    def _from_files(self) -> list[dict[str, Any]]:
        root = Path(self.settings.queries_dir)
        if not root.is_dir():
            return []
        items: list[dict[str, Any]] = []
        for path in sorted(root.rglob("*")):
            if path.suffix.lower() not in {".yaml", ".yml", ".sql", ".json"}:
                continue
            # attribution / readme atla
            if path.name.lower() in {"readme.md", "sources.md", "attribution.yaml"}:
                continue
            code = path.stem
            if path.suffix.lower() in {".yaml", ".yml", ".json"}:
                try:
                    text = path.read_text(encoding="utf-8")
                    if path.suffix.lower() == ".json":
                        data = json.loads(text)
                    else:
                        data = yaml.safe_load(text) or {}
                except Exception:
                    continue
                # { queries: [...] } wrapper
                if isinstance(data, dict) and isinstance(data.get("queries"), list):
                    data = data["queries"]
                if isinstance(data, list):
                    for i, row in enumerate(data):
                        if isinstance(row, dict):
                            items.append(self._normalize_row(row, code, path, index=i))
                elif isinstance(data, dict):
                    items.append(self._normalize_row(data, code, path))
            else:
                items.append(
                    {
                        "id": f"file-{code}",
                        "code": code,
                        "name": code,
                        "category": path.parent.name if path.parent != root else "genel",
                        "sql_template": path.read_text(encoding="utf-8"),
                        "parameters": ["firm_no", "period"],
                        "source": "pool_file",
                    }
                )
        return items

    def _normalize_row(
        self,
        row: dict[str, Any],
        file_stem: str,
        path: Path,
        *,
        index: Optional[int] = None,
    ) -> dict[str, Any]:
        code = row.get("code") or (f"{file_stem}_{index}" if index is not None else file_stem)
        return {
            "id": row.get("id") or code,
            "code": code,
            "name": row.get("name") or code,
            "category": row.get("category") or path.parent.name,
            "subcategory": row.get("subcategory"),
            "table_name": row.get("table_name") or row.get("table"),
            "description_tr": row.get("description_tr") or row.get("description"),
            "sql_template": row.get("sql_template") or row.get("sql"),
            "parameters": row.get("parameters") or ["firm_no", "period"],
            "attribution": row.get("attribution"),
            "source": "pool_file",
        }

    def load_companies_yaml(self) -> list[dict[str, Any]]:
        path = Path(self.settings.companies_yaml)
        if not path.is_file():
            return []
        try:
            data = yaml.safe_load(path.read_text(encoding="utf-8")) or []
            return data if isinstance(data, list) else data.get("companies", [])
        except Exception as e:
            logger.warning("companies.yaml read failed: %s", e)
            return []

    def match_intent(self, intent: str, *, limit: int = 5) -> list[dict[str, Any]]:
        """NL/intent → havuz şablon eşleştirme (Object yok; admin generate fallback)."""
        text = (intent or "").lower()
        keywords = {
            "cari": ["cari", "müşteri", "musteri", "clcard", "clfline", "ekstre"],
            "stok": ["stok", "malzeme", "items", "ambar", "stline"],
            "fatura": ["fatura", "invoice", "satış", "satis", "alış", "alis"],
            "siparis": ["sipariş", "siparis", "orfiche", "orfline", "order"],
            "kasa": ["kasa", "kscard", "kslines", "csroll"],
            "banka": ["banka", "bnfline", "bnfiche", "bankacc", "havale"],
            "muhasebe": ["muhasebe", "emfline", "emfiche", "emuhtot", "hesap"],
            "cek": ["çek", "cek", "senet", "cscard", "cstrans"],
            "sabit": ["sabit", "kıymet", "kiymet", "demirbaş", "demirbas", "fixed", "fxcard"],
            "ebelge": ["e-fatura", "efatura", "e-belge", "ebelge", "earsiv", "e-arşiv"],
            "uretim": ["üretim", "uretim", "iş emri", "is emri", "work order", "prod"],
        }
        scores: list[tuple[int, str]] = []
        for cat, words in keywords.items():
            score = sum(1 for w in words if w in text)
            if score:
                scores.append((score, cat))
        scores.sort(key=lambda x: -x[0])
        preferred = [c for _, c in scores[:3]]
        return preferred[:limit]

    def save_to_pool_file(
        self,
        *,
        query_id: str,
        code: str,
        name: str,
        sql_template: str,
        category: str = "nl_saved",
        description_tr: str = "",
        parameters: Optional[list[str]] = None,
        subcategory: Optional[str] = None,
    ) -> dict[str, Any]:
        """
        Üretilen SQL'i ortak havuza yazar: config/queries/pool_nl_saved.yaml
        Object DLL SQL üretmez — API AI çıktısı buraya kaydedilir.
        """
        root = Path(self.settings.queries_dir)
        root.mkdir(parents=True, exist_ok=True)
        path = root / "pool_nl_saved.yaml"

        entry = {
            "id": query_id,
            "code": code,
            "name": name,
            "category": category,
            "subcategory": subcategory or "nl_to_sql",
            "description_tr": description_tr or name,
            "sql_template": sql_template.strip(),
            "parameters": parameters
            or (
                ["firm_no", "period"]
                if "{FirmNo}" in sql_template or "LG_" in sql_template
                else []
            ),
            "source": "nl_saved",
        }

        existing: list[dict[str, Any]] = []
        if path.is_file():
            try:
                raw = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
                if isinstance(raw, dict) and isinstance(raw.get("queries"), list):
                    existing = [q for q in raw["queries"] if isinstance(q, dict)]
                elif isinstance(raw, list):
                    existing = [q for q in raw if isinstance(q, dict)]
            except Exception as e:
                logger.warning("pool_nl_saved read failed: %s", e)

        replaced = False
        for i, q in enumerate(existing):
            if str(q.get("id")) == query_id or str(q.get("code")) == code:
                existing[i] = {**q, **entry}
                replaced = True
                break
        if not replaced:
            existing.append(entry)

        payload = {
            "version": 1,
            "description": "NL→SQL ile kaydedilen ortak havuz sorguları (API AI; Object DLL değil)",
            "queries": existing,
        }
        path.write_text(
            yaml.safe_dump(
                payload, allow_unicode=True, sort_keys=False, default_flow_style=False
            ),
            encoding="utf-8",
        )
        return {
            "success": True,
            "path": str(path),
            "replaced": replaced,
            "query": entry,
            "count": len(existing),
        }


_catalog: Optional[CatalogService] = None


def get_catalog() -> CatalogService:
    global _catalog
    if _catalog is None:
        _catalog = CatalogService()
    return _catalog
