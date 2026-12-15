"""
Sorgu satır limiti yardımcıları.

Amaç: SQL'deki sabit TOP 5000 ile sessiz kesmeyi kaldırmak;
sayfalama (OFFSET/FETCH) ve toplam satır (COUNT OVER) meta bilgisi üretmek.

Sync /run: Redis yoksa bellek TTL yeter. RabbitMQ yalnızca opsiyonel async rapor job.
"""

from __future__ import annotations

import re
from typing import Any, Optional

# SELECT TOP n / SELECT TOP (n)
_TOP_RE = re.compile(
    r"(?is)\bSELECT\s+TOP\s*\(?\s*(\d+)\s*\)?\s+",
)
_ORDER_BY_RE = re.compile(r"(?is)\bORDER\s+BY\b")
_OFFSET_RE = re.compile(r"(?is)\bOFFSET\s+\d+\s+ROWS\b")
_TOTAL_COL = "__exfin_total_rows"


def strip_top(sql: str) -> tuple[str, Optional[int]]:
    """İlk SELECT TOP n'i kaldırır; önceki n değerini döner."""
    m = _TOP_RE.search(sql or "")
    if not m:
        return sql or "", None
    prev = int(m.group(1))
    # TOP n'i sil, SELECT kalsın
    new_sql = sql[: m.start()] + "SELECT " + sql[m.end() :]
    return new_sql, prev


def lift_top(sql: str, max_rows: int) -> tuple[str, Optional[int]]:
    """
    TOP n varsa ve n < max_rows ise TOP max_rows yap.
    n >= max_rows ise olduğu gibi bırak (güvenlik tavanı).
    TOP yoksa dokunma (fetch tarafı tavan uygular).
    """
    m = _TOP_RE.search(sql or "")
    if not m:
        return sql or "", None
    prev = int(m.group(1))
    if prev >= max_rows:
        return sql, prev
    new_sql = sql[: m.start()] + f"SELECT TOP ({int(max_rows)}) " + sql[m.end() :]
    return new_sql, prev


def inject_total_over(sql: str) -> str:
    """
    SELECT listesine COUNT(*) OVER() AS __exfin_total_rows ekler.
    Zaten varsa dokunmaz. TOP'tan önce pencere hesaplanır → gerçek toplam.
    """
    text = (sql or "").strip()
    if not text or _TOTAL_COL in text:
        return text
    m = _TOP_RE.search(text)
    if m:
        # SELECT TOP n <cols> → SELECT TOP n COUNT(*) OVER() AS col, <cols>
        return (
            text[: m.end()]
            + f"COUNT(*) OVER() AS {_TOTAL_COL}, "
            + text[m.end() :]
        )
    # SELECT <cols>
    m2 = re.search(r"(?is)^\s*SELECT\s+", text)
    if not m2:
        return text
    return text[: m2.end()] + f"COUNT(*) OVER() AS {_TOTAL_COL}, " + text[m2.end() :]


def apply_offset_fetch(sql: str, offset: int, limit: int) -> str:
    """
    TOP kaldırıp OFFSET/FETCH ekler (ORDER BY zorunlu).
    ORDER BY yoksa TOP(limit) ile sınırlar + OFFSET desteklenmez → sadece lift.
    """
    offset = max(0, int(offset))
    limit = max(1, int(limit))
    text, _prev = strip_top(sql)
    if _OFFSET_RE.search(text):
        # Zaten sayfalı — sadece bırak
        return text
    if not _ORDER_BY_RE.search(text):
        # ORDER BY yok → OFFSET kullanılamaz; TOP(limit) uygula
        lifted, _ = lift_top(text, limit)
        # lift_top TOP yoksa eklemez — yoksa SELECT TOP ekle
        if not _TOP_RE.search(lifted):
            lifted = re.sub(
                r"(?is)^\s*SELECT\s+",
                f"SELECT TOP ({limit}) ",
                lifted,
                count=1,
            )
        return lifted
    # Trailing ; temizle
    text = text.rstrip().rstrip(";").rstrip()
    return f"{text}\nOFFSET {offset} ROWS FETCH NEXT {limit} ROWS ONLY"


def prepare_query(
    sql: str,
    *,
    max_rows: int,
    offset: int = 0,
    limit: Optional[int] = None,
    want_total: bool = True,
) -> dict[str, Any]:
    """
    Çalıştırılacak SQL + meta üretir.

    - limit None: TOP 5000'i max_rows'a yükselt (tam çekim, güvenlik tavanı)
    - limit set: OFFSET/FETCH sayfalama
    """
    original = (sql or "").strip()
    page_limit = int(limit) if limit is not None else None
    meta: dict[str, Any] = {
        "original_top": None,
        "paging": False,
        "offset": max(0, int(offset)),
        "limit": page_limit,
        "max_rows": int(max_rows),
    }

    if page_limit is not None:
        prepared = apply_offset_fetch(original, meta["offset"], page_limit)
        meta["paging"] = True
        if want_total:
            prepared = inject_total_over(prepared)
        meta["sql"] = prepared
        return meta

    lifted, prev_top = lift_top(original, max_rows)
    meta["original_top"] = prev_top
    if want_total:
        lifted = inject_total_over(lifted)
    meta["sql"] = lifted
    return meta


def extract_total_and_strip(rows: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], Optional[int]]:
    """__exfin_total_rows kolonunu satırlardan ayırır."""
    if not rows:
        return rows, None
    total: Optional[int] = None
    cleaned: list[dict[str, Any]] = []
    for r in rows:
        if not isinstance(r, dict):
            cleaned.append(r)  # type: ignore[arg-type]
            continue
        if _TOTAL_COL in r:
            if total is None:
                try:
                    total = int(r[_TOTAL_COL])
                except (TypeError, ValueError):
                    total = None
            item = {k: v for k, v in r.items() if k != _TOTAL_COL}
            cleaned.append(item)
        else:
            cleaned.append(r)
    return cleaned, total


_IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def build_aggregate_sql(inner_sql: str, sum_columns: Optional[list[str]] = None) -> str:
    """
    Grid verisinden bağımsız özet: COUNT(*) + SUM(kolonlar).
    TOP / OFFSET kaldırılır; tüm eşleşen satırlar üzerinden aggregate.
    """
    base, _ = strip_top(inner_sql or "")
    base = base.rstrip().rstrip(";").rstrip()
    # OFFSET/FETCH varsa kaldır (özet tüm satırlar)
    base = re.sub(r"(?is)\s+OFFSET\s+\d+\s+ROWS(?:\s+FETCH\s+NEXT\s+\d+\s+ROWS\s+ONLY)?\s*$", "", base)
    parts = ["COUNT(*) AS row_total"]
    for col in sum_columns or []:
        name = str(col or "").strip()
        if not _IDENT_RE.match(name):
            continue
        parts.append(f"SUM(TRY_CONVERT(FLOAT, [{name}])) AS sum_{name}")
    select_list = ",\n  ".join(parts)
    return f"SELECT\n  {select_list}\nFROM (\n{base}\n) AS _exfin_agg"
