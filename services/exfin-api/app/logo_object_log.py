"""Logo Object audit / hata log kutuphanesi.

stdlib ``logging`` + ``RotatingFileHandler`` (ek bagimlilik yok).

Dosyalar (``settings.log_dir`` / ``logs/``):
  - ``logo-object.log``       — tum Object olaylari (INFO+)
  - ``logo-object-error.log`` — WARNING / ERROR
  - ``logo-object.jsonl``     — yapilandirilmis satirlar (WinForms / API okur)

WinForms Setup ayni dosyalari ``InstallDir\\logs`` altindan okur.
"""

from __future__ import annotations

import json
import logging
import threading
import traceback
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Any, Optional

_LOGGER_NAME = "exfin.logo_object"
_lock = threading.Lock()
_configured = False

# Sabit dosya adlari — Setup ve API ayni sozlesme
LOG_ALL = "logo-object.log"
LOG_ERROR = "logo-object-error.log"
LOG_JSONL = "logo-object.jsonl"


def _log_dir() -> Path:
    try:
        from app.config import get_settings

        settings = get_settings()
        raw = getattr(settings, "log_dir", None) or ""
        if raw:
            p = Path(str(raw))
            p.mkdir(parents=True, exist_ok=True)
            return p
    except Exception:
        pass
    # Frozen / Setup yaninda
    try:
        from app.config import resolve_base_dir

        p = resolve_base_dir() / "logs"
    except Exception:
        p = Path.cwd() / "logs"
    p.mkdir(parents=True, exist_ok=True)
    return p


def ensure_logo_object_logging() -> logging.Logger:
    """Idempotent: Object logger + rotating handlers."""
    global _configured
    log = logging.getLogger(_LOGGER_NAME)
    with _lock:
        if _configured and log.handlers:
            return log
        log.setLevel(logging.DEBUG)
        log.propagate = True  # root exfin-api.log'a da dussun
        log_dir = _log_dir()
        fmt = logging.Formatter(
            "%(asctime)s | %(levelname)-8s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
        # Tum olaylar
        all_h = RotatingFileHandler(
            log_dir / LOG_ALL,
            maxBytes=5 * 1024 * 1024,
            backupCount=8,
            encoding="utf-8",
        )
        all_h.setLevel(logging.INFO)
        all_h.setFormatter(fmt)
        log.addHandler(all_h)
        # Hatalar
        err_h = RotatingFileHandler(
            log_dir / LOG_ERROR,
            maxBytes=5 * 1024 * 1024,
            backupCount=10,
            encoding="utf-8",
        )
        err_h.setLevel(logging.WARNING)
        err_h.setFormatter(fmt)
        log.addHandler(err_h)
        _configured = True
    return log


def _append_jsonl(record: dict[str, Any]) -> None:
    path = _log_dir() / LOG_JSONL
    line = json.dumps(record, ensure_ascii=False, default=str)
    with _lock:
        try:
            # Basit rotate: 8 MB uzerinde .1 yedek
            if path.is_file() and path.stat().st_size > 8 * 1024 * 1024:
                bak = path.with_suffix(".jsonl.1")
                try:
                    if bak.is_file():
                        bak.unlink()
                    path.replace(bak)
                except OSError:
                    pass
            with path.open("a", encoding="utf-8") as f:
                f.write(line + "\n")
        except OSError:
            pass


def log_object_event(
    level: str,
    message: str,
    *,
    op: str = "",
    firm_no: str = "",
    period: str = "",
    username: str = "",
    progid: str = "",
    mode: str = "",
    success: Optional[bool] = None,
    error: Optional[str] = None,
    detail: Optional[dict[str, Any]] = None,
    exc: Optional[BaseException] = None,
) -> None:
    """Tek Object olayı — metin log + JSONL."""
    log = ensure_logo_object_logging()
    lvl = (level or "INFO").upper()
    parts = []
    if op:
        parts.append(f"op={op}")
    if firm_no:
        parts.append(f"firm={firm_no}")
    if period:
        parts.append(f"period={period}")
    if username:
        parts.append(f"user={username}")
    if progid:
        parts.append(f"progid={progid}")
    if mode:
        parts.append(f"mode={mode}")
    if success is True:
        parts.append("ok=1")
    elif success is False:
        parts.append("ok=0")
    prefix = ("[" + " ".join(parts) + "] ") if parts else ""
    text = prefix + (message or "")
    if error:
        text = f"{text} | error={error}"
    if exc is not None:
        text = f"{text} | exc={type(exc).__name__}: {exc}"

    log_level = getattr(logging, lvl, logging.INFO)
    if log_level >= logging.ERROR and exc is not None:
        log.error(text, exc_info=exc)
    elif log_level >= logging.ERROR:
        log.error(text)
    elif log_level >= logging.WARNING:
        log.warning(text)
    else:
        log.info(text)

    record: dict[str, Any] = {
        "ts": datetime.now(timezone.utc).isoformat(),
        "level": lvl,
        "message": message or "",
        "op": op or None,
        "firm_no": firm_no or None,
        "period": period or None,
        "username": username or None,
        "progid": progid or None,
        "mode": mode or None,
        "success": success,
        "error": error or (str(exc) if exc else None),
    }
    if detail:
        record["detail"] = detail
    if exc is not None:
        record["exc_type"] = type(exc).__name__
        record["traceback"] = "".join(
            traceback.format_exception(type(exc), exc, exc.__traceback__)
        )[-4000:]
    _append_jsonl(record)


def read_logo_object_logs(
    *,
    source: str = "error",
    tail: int = 200,
    errors_only: bool = False,
) -> dict[str, Any]:
    """WinForms / API: son N satiri oku.

    source: ``error`` | ``all`` | ``jsonl``
    """
    log_dir = _log_dir()
    src = (source or "error").strip().lower()
    if src in ("error", "errors", "err"):
        path = log_dir / LOG_ERROR
    elif src in ("all", "full", "info"):
        path = log_dir / LOG_ALL
    elif src in ("jsonl", "json"):
        path = log_dir / LOG_JSONL
    else:
        path = log_dir / LOG_ERROR

    n = max(1, min(int(tail or 200), 2000))
    if not path.is_file():
        return {
            "ok": True,
            "path": str(path),
            "exists": False,
            "lines": [],
            "count": 0,
            "log_dir": str(log_dir),
            "files": {
                "all": str(log_dir / LOG_ALL),
                "error": str(log_dir / LOG_ERROR),
                "jsonl": str(log_dir / LOG_JSONL),
            },
        }

    try:
        # Buyuk dosyada sondan oku
        raw_lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError as e:
        return {
            "ok": False,
            "error": str(e),
            "path": str(path),
            "lines": [],
            "count": 0,
            "log_dir": str(log_dir),
        }

    if errors_only and src in ("all", "full", "info"):
        raw_lines = [
            ln
            for ln in raw_lines
            if " | WARNING" in ln or " | ERROR" in ln or '"level": "ERROR"' in ln
            or '"level": "WARNING"' in ln
        ]

    lines = raw_lines[-n:]
    return {
        "ok": True,
        "path": str(path),
        "exists": True,
        "lines": lines,
        "count": len(lines),
        "total_lines": len(raw_lines),
        "log_dir": str(log_dir),
        "files": {
            "all": str(log_dir / LOG_ALL),
            "error": str(log_dir / LOG_ERROR),
            "jsonl": str(log_dir / LOG_JSONL),
        },
    }


def log_paths() -> dict[str, str]:
    d = _log_dir()
    return {
        "log_dir": str(d),
        "all": str(d / LOG_ALL),
        "error": str(d / LOG_ERROR),
        "jsonl": str(d / LOG_JSONL),
    }
