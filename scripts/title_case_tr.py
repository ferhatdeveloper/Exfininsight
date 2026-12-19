#!/usr/bin/env python3
"""Türkçe Başlık Düzeni (Title Case TR) — rapor display adları."""
import re

TR_LOWER = str.maketrans({"İ": "i", "I": "ı", "Ş": "ş", "Ğ": "ğ", "Ü": "ü", "Ö": "ö", "Ç": "ç"})
TR_UPPER = str.maketrans({"i": "İ", "ı": "I", "ş": "Ş", "ğ": "Ğ", "ü": "Ü", "ö": "Ö", "ç": "Ç"})

ABBREVS = {
    "KDV", "SQL", "API", "BI", "KPI", "WIP", "NL", "IQD", "USD", "ERP", "CRM",
    "PDF", "XML", "JSON", "REST", "COM", "DLL", "SKU", "VAT", "GIB", "EFT",
    "POS", "ROI", "SSO", "JWT", "HTTP", "URL", "UI", "UX", "AI", "ML", "ID",
    "OK", "CSV", "ETL", "SLA", "SIGN", "AMOUNT",
}

def tr_lower(s: str) -> str:
    return s.translate(TR_LOWER).lower()

def is_ascii_word(s: str) -> bool:
    return bool(re.fullmatch(r"[A-Za-z]+", s))

def title_mid(mid: str) -> str:
    if not mid:
        return mid
    if re.fullmatch(r"[\d./:%+\-xX]+", mid):
        return mid
    core = re.sub(r"[^0-9A-Za-zİıŞşĞğÜüÖöÇç]+", "", mid)
    if is_ascii_word(core) and core.upper() in ABBREVS:
        return core.upper()
    if is_ascii_word(core) and re.fullmatch(r"[A-Z]{2,}", core) and core.upper() not in ABBREVS:
        fl = core.lower()
        return fl[0].upper() + fl[1:]
    fl = tr_lower(mid)
    ch0 = fl[0]
    if ch0 == "i":
        first = "İ"
    elif ch0 == "ı":
        first = "I"
    elif ch0 in "çğöşü":
        first = ch0.translate(TR_UPPER)
    else:
        first = ch0.upper()
    return first + fl[1:]

def title_token(tok: str) -> str:
    if not tok or tok.isspace():
        return tok
    if re.fullmatch(r"[\d./:%+\-]+", tok):
        return tok
    parts = re.split(r"([/\-])", tok)
    out = []
    for p in parts:
        if p in "/-":
            out.append(p)
            continue
        if not p:
            continue
        m = re.match(r"^([^0-9A-Za-zİıŞşĞğÜüÖöÇç]*)(.*?)([^0-9A-Za-zİıŞşĞğÜüÖöÇç]*)$", p)
        if not m:
            out.append(p)
            continue
        pre, mid, post = m.group(1), m.group(2), m.group(3)
        if not mid:
            out.append(p)
            continue
        out.append(pre + title_mid(mid) + post)
    return "".join(out)

def title_case_tr(s: str) -> str:
    s = (s or "").strip()
    words = re.split(r"(\s+)", s)
    return "".join(title_token(w) if not w.isspace() else w for w in words)

if __name__ == "__main__":
    import sys
    for line in sys.stdin:
        print(title_case_tr(line.rstrip("\n")))
