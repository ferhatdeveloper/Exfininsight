"""
Opsiyonel Logo Object adaptörü.

- Okuma: varsayılan MSSQL (havuz / database/execute). Object get_table opt-in
  (LOGO_OBJECT_READ_VIA_OBJECT=false).
- Yazma: LOGO_OBJECT_WRITE_ENABLED — yalnızca Object; MSSQL DML yok.
- Idle: LOGO_OBJECT_IDLE_POLICY + max_concurrent (varsayılan tek yazma).
- Windows'ta: COM (progid) veya EXE subprocess (LOGO_OBJECT_EXE_PATH)
- Mac/Linux: import-safe; enabled olsa bile net hata döner

Hook noktaları (Windows):
  - COM: win32com.client.Dispatch(LOGO_OBJECT_PROGID)
    resmi: UnityObjects.UnityApplication (docs.logo); adaylar: Logo.Object, …
  - EXE: LOGO_OBJECT_EXE_PATH + JSON stdin/stdout protokolü (dokümante stub)

Bitness: LOBJECTS.dll tipik 32-bit in-proc. 64-bit Python/ExfinApi için
REGISTER.BAT / LOBJECTS.exe /RegServer (out-of-proc) gerekir.
"""

from __future__ import annotations

import json
import logging
import struct
import subprocess
import sys
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator, Optional

from app.config import Settings, get_settings
from app.models.schemas import (
    CreateDocumentRequest,
    CreateDocumentResponse,
    LogoObjectRequest,
    LogoObjectResponse,
)
from app.rate_limit import ConcurrentLimiter

logger = logging.getLogger(__name__)

# Okuma (LOGO_OBJECT_ENABLED yeterli)
READ_OPERATIONS = frozenset(
    {
        "open_firm",
        "open",
        "get_table",
        "table",
        "get_object",
        "object",
    }
)

# Yazma (LOGO_OBJECT_WRITE_ENABLED şart)
WRITE_OPERATIONS = frozenset(
    {
        "create_document",
        "document",
        "execute_script",
        "run_script",
        "script",
        "custom",
    }
)

# create_document için güvenli belge tipi allowlist (fixture kökleriyle uyumlu + genel)
DEFAULT_DOCUMENT_TYPES = frozenset(
    {
        "SALES_INVOICES",
        "PURCHASE_INVOICES",
        "DAT_LOCAL",
        "STORAGE_TRANSFER",
        "ORDER_SLIPS",
        "DISPATCHES",
        "ARP_VOUCHERS",
        "SAFEDEPOSITS",
        "BANKVOUCHERS",
        "DEMAND_SLIPS",
    }
)

# docs.logo CreateObject("UnityObjects.UnityApplication") — sirayla denenir
PROGID_CANDIDATES = (
    "UnityObjects.UnityApplication",
    "Logo.Object",
    "UnityAppServer",
    "Logo.UnityObjects",
    "UnityObjects.Application",
)


class LogoObjectDisabled(Exception):
    """Logo Object kapalı veya bu host'ta kullanılamıyor."""


class LogoObjectWriteDisabled(Exception):
    """Object yazma kapalı (LOGO_OBJECT_WRITE_ENABLED=false)."""


class LogoObjectReadDisabled(Exception):
    """Object ile okuma kapalı (LOGO_OBJECT_READ_VIA_OBJECT=false)."""


class LogoObjectBusy(Exception):
    """Object yazma slot’u dolu (IDLE_POLICY=reject)."""


def _com_login_rejected(raw: Any) -> bool:
    """Unity Login False/0 dönerse kimlik reddedildi."""
    if raw is False:
        return True
    if isinstance(raw, (int, float)) and raw == 0:
        return True
    if isinstance(raw, str) and raw.strip().lower() in {"false", "0"}:
        return True
    return False


class LogoObjectAdapter:
    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self._com: Any = None
        self._com_started_at = 0.0
        self._last_recycle_reason = ""
        self._com_busy = 0
        self._recycle_pending = ""
        self._com_lock = threading.Lock()
        max_c = max(1, int(getattr(self.settings, "logo_object_max_concurrent", 1) or 1))
        self._write_limiter = ConcurrentLimiter(max_c)

    @property
    def enabled(self) -> bool:
        return bool(self.settings.logo_object_enabled)

    @property
    def write_enabled(self) -> bool:
        return bool(self.enabled and self.settings.logo_object_write_enabled)

    @property
    def read_via_object(self) -> bool:
        """Opt-in: get_table / open_firm COM. Varsayılan False → okuma MSSQL."""
        return bool(
            self.enabled and getattr(self.settings, "logo_object_read_via_object", False)
        )

    @property
    def idle_policy(self) -> str:
        raw = (getattr(self.settings, "logo_object_idle_policy", None) or "serialize")
        pol = str(raw).strip().lower()
        if pol not in {"serialize", "reject", "queue"}:
            return "serialize"
        return pol

    @property
    def available(self) -> bool:
        if not self.enabled:
            return False
        mode = self._resolve_mode()
        if mode in {"stub", "http"}:
            return True
        return sys.platform.startswith("win")

    def custom_method_allowlist(self) -> frozenset[str]:
        raw = (self.settings.logo_object_custom_methods or "").strip()
        if not raw:
            return frozenset()
        return frozenset(m.strip() for m in raw.split(",") if m.strip())

    def _resolve_mode(self) -> str:
        mode = (self.settings.logo_object_mode or "auto").lower()
        if mode != "auto":
            return mode
        if self.settings.logo_object_http_url:
            return "http"
        if self.settings.logo_object_exe_path:
            return "exe"
        if sys.platform.startswith("win"):
            return "com"
        return "stub"

    def status(self) -> dict[str, Any]:
        mode = self._resolve_mode()
        allow = sorted(self.custom_method_allowlist())
        return {
            "enabled": self.enabled,
            "write_enabled": self.write_enabled,
            "write_config_flag": "LOGO_OBJECT_WRITE_ENABLED",
            "write_config_value": bool(self.settings.logo_object_write_enabled),
            "read_via_object": self.read_via_object,
            "read_via_object_flag": "LOGO_OBJECT_READ_VIA_OBJECT",
            "read_via_object_value": bool(
                getattr(self.settings, "logo_object_read_via_object", False)
            ),
            "idle_policy": self.idle_policy,
            "idle_policy_flag": "LOGO_OBJECT_IDLE_POLICY",
            "max_concurrent": self._write_limiter.max_concurrent,
            "session_hours": float(
                getattr(self.settings, "logo_object_session_hours", 6) or 0
            ),
            "max_memory_mb": int(
                getattr(self.settings, "logo_object_max_memory_mb", 1024) or 0
            ),
            "timeout_sec": float(
                getattr(self.settings, "logo_object_timeout_sec", 120) or 120
            ),
            "session_open": self._com is not None,
            "session_age_sec": (
                int(time.time() - self._com_started_at) if self._com_started_at else 0
            ),
            "last_recycle_reason": self._last_recycle_reason or None,
            "com_busy": int(self._com_busy or 0),
            "recycle_pending": self._recycle_pending or None,
            "write_slots": self._write_limiter.stats(),
            "write_queue": getattr(self.settings, "logo_object_write_queue", "") or None,
            "platform": sys.platform,
            "available": self.available,
            "mode": mode,
            "progid": self.settings.logo_object_progid,
            "progid_candidates": list(PROGID_CANDIDATES),
            "python_bits": struct.calcsize("P") * 8,
            "dll_path": getattr(self.settings, "logo_object_dll_path", "") or None,
            "exe_path": self.settings.logo_object_exe_path or None,
            "http_url": self.settings.logo_object_http_url or None,
            "read_operations": sorted(READ_OPERATIONS),
            "write_operations": sorted(WRITE_OPERATIONS),
            "custom_methods_allowlist": allow,
            "document_types_allowlist": sorted(DEFAULT_DOCUMENT_TYPES),
            "primary_read": "mssql",
            "mssql_dml": False,
            "message": (
                (
                    "Logo Object aktif"
                    + (" (yazma açık)." if self.write_enabled else " (yazma kapalı).")
                    + (
                        " Okuma COM açık (önerilmez)."
                        if self.read_via_object
                        else " Okuma: MSSQL."
                    )
                )
                if self.available and self.enabled
                else (
                    "Logo Object kapalı (LOGO_OBJECT_ENABLED=false). "
                    "Birincil yol: MSSQL (/api/v1/database/* — yalnız SELECT)."
                    if not self.enabled
                    else "Logo Object: Windows COM/EXE, HTTP sidecar veya mode=stub."
                )
            ),
        }

    @asynccontextmanager
    async def write_slot(self) -> AsyncIterator[None]:
        """Object yazma slot’u — varsayılan tek eşzamanlı (serialize)."""
        policy = self.idle_policy
        if policy == "reject" and self._write_limiter.in_flight >= self._write_limiter.max_concurrent:
            raise LogoObjectBusy(
                "Logo Object yazma meşgul (LOGO_OBJECT_IDLE_POLICY=reject). "
                "Bekleyin veya use_queue / RabbitMQ kullanın."
            )
        async with self._write_limiter.slot():
            yield

    def open_firm(self, firm_no: str, period: str) -> dict[str, Any]:
        """Hook: firma/dönem bağlamı aç."""
        return {"firm_no": firm_no, "period": period, "opened": False, "stub": True}

    def execute_script(self, script: str) -> Any:
        """Hook: script çalıştır."""
        raise LogoObjectDisabled("execute_script requires enabled Logo Object runtime")

    def get_table(self, table_name: str) -> Any:
        """Hook: tablo nesnesi."""
        raise LogoObjectDisabled("get_table requires enabled Logo Object runtime")

    def generate_object_script(
        self,
        *,
        sql: str,
        firm_no: str,
        period: str,
    ) -> dict[str, Any]:
        """
        Nadir admin: Logo Object NewQuery / OpenDirect script stub üretir.
        Gerçek COM çağrısı yapmaz; yalnızca script metni döner.
        Havuz execute bu metodu KULLANMAZ.
        """
        firm = str(firm_no or "001").zfill(3) if str(firm_no).isdigit() else str(firm_no)
        per = str(period or "01").zfill(2) if str(period).isdigit() else str(period)
        # Unity / Logo Object klasik desen (docs.logo / NewQuery + Statement + OpenDirect)
        script = f"""
// Logo Object — admin generate stub (UnityApp.NewQuery / OpenDirect)
// Kaynak desen: Logo Objects IQuery.Statement + OpenDirect
// Firm={firm} Period={per}
var Qry = UnityApp.NewQuery();
Qry.Statement = @\"{sql.replace('"', '""')}\";
if (Qry.OpenDirect()) {{
  bool res = Qry.First();
  while (res) {{
    // QueryFields / FieldByName...
    res = Qry.Next();
  }}
  Qry.Close();
}} else {{
  // Qry.DBErrorDesc
}}
""".strip()
        return {
            "script": script,
            "pattern": "NewQuery+Statement+OpenDirect",
            "firm_no": firm,
            "period": per,
            "note": (
                "Bu yalnızca admin script stub'udur. "
                "Üretim sorguları havuzdan MSSQL ile çalışır; Object meşgul edilmez."
            ),
        }

    def _ensure_runtime(self) -> str:
        if not self.enabled:
            raise LogoObjectDisabled(
                "Logo Object disabled (LOGO_OBJECT_ENABLED=false). "
                "Use /api/v1/database/execute (MSSQL SELECT) instead."
            )
        mode = self._resolve_mode()
        if mode in {"stub", "http"}:
            return mode
        if not sys.platform.startswith("win") and mode in {"com", "exe"}:
            raise LogoObjectDisabled(
                "Logo Object COM/EXE requires Windows with Logo Object Runtime."
            )
        return mode

    def _ensure_write(self) -> None:
        if not self.write_enabled:
            raise LogoObjectWriteDisabled(
                "Logo Object yazma kapalı (LOGO_OBJECT_WRITE_ENABLED=false). "
                "Belge oluşturma / script / custom için Setup'ta yazma iznini açın. "
                "MSSQL DML açılmaz; yazma yalnızca Object COM/EXE."
            )

    def _classify_operation(self, op: str) -> str:
        """'read' | 'write' | 'unknown'"""
        if op in READ_OPERATIONS:
            return "read"
        if op in WRITE_OPERATIONS:
            return "write"
        return "unknown"

    def _ensure_read_via_object(self) -> None:
        if not self.read_via_object:
            raise LogoObjectReadDisabled(
                "Object ile okuma kapalı (LOGO_OBJECT_READ_VIA_OBJECT=false). "
                "Okuma: GET/POST /api/v1/queries/*/run veya POST /api/v1/database/execute "
                "(MSSQL SELECT). Object get_table/open_firm için opt-in flag gerekir."
            )

    def _ensure_operation_allowed(self, op: str, payload: dict[str, Any]) -> None:
        kind = self._classify_operation(op)
        if kind == "read":
            self._ensure_read_via_object()
            return
        if kind == "write":
            self._ensure_write()
            if op == "custom":
                method = str(payload.get("method") or "").strip()
                allow = self.custom_method_allowlist()
                if not method:
                    raise ValueError("custom operation requires payload.method")
                if not allow:
                    raise LogoObjectWriteDisabled(
                        "custom COM metodu kapalı: LOGO_OBJECT_CUSTOM_METHODS "
                        "allowlist boş. Örn: NewDocument,Post,Apply"
                    )
                if method not in allow:
                    raise LogoObjectWriteDisabled(
                        f"COM metodu allowlist dışı: {method}. "
                        f"İzinli: {', '.join(sorted(allow))}"
                    )
            return
        # Rastgele COM metodu (production): kapalı — yazma + custom allowlist şart
        self._ensure_write()
        allow = self.custom_method_allowlist()
        if op not in allow:
            raise LogoObjectWriteDisabled(
                f"Bilinmeyen Object operation kapalı: {op}. "
                "İzinli okuma (opt-in): open_firm, get_table, get_object. "
                "Yazma: create_document, execute_script, custom (allowlist). "
                "Veya LOGO_OBJECT_CUSTOM_METHODS içine metod ekleyin."
            )

    def _normalize_document_type(self, doc_type: str) -> str:
        name = (doc_type or "").strip().upper()
        if not name:
            raise ValueError("document_type zorunlu")
        if name not in DEFAULT_DOCUMENT_TYPES:
            raise ValueError(
                f"document_type allowlist dışı: {doc_type}. "
                f"İzinli: {', '.join(sorted(DEFAULT_DOCUMENT_TYPES))}"
            )
        return name

    def _progid_try_list(self, preferred: Optional[str] = None) -> list[str]:
        """Preferred + bilinen adaylar (tekrarsiz)."""
        out: list[str] = []
        for pid in (
            preferred,
            self.settings.logo_object_progid,
            *PROGID_CANDIDATES,
        ):
            s = (pid or "").strip()
            if s and s not in out:
                out.append(s)
        return out or ["UnityObjects.UnityApplication"]

    @staticmethod
    def _com_dispatch_hint(err: BaseException, dll_path: str = "") -> str:
        """80040154 / CLSID sifir — Turkce rehber (bitness + regsvr32)."""
        msg = str(err)
        low = msg.lower()
        bits = struct.calcsize("P") * 8
        lines = [f"Dispatch basarisiz ({bits}-bit Python): {msg}"]
        if (
            "80040154" in msg
            or "class not registered" in low
            or "invalid class string" in low
        ):
            lines.append(
                "COM kayit yok (CLSID sifir / 80040154). "
                "Yonetici Setup → DLL kaydet (regsvr32) veya Logo REGISTER.BAT; "
                "LOBJECTS.exe /RegServer (64-bit ExfinApi icin onemli)."
            )
            lines.append("ProgID: UnityObjects.UnityApplication")
            if bits == 64:
                lines.append(
                    "Not: LOBJECTS.dll tipik 32-bit in-proc; 64-bit surec "
                    "out-of-proc LOBJECTS.exe kaydi ister (veya 32-bit Python)."
                )
            if dll_path:
                lines.append(f"DLL: {dll_path}")
        return " ".join(lines)

    def _dispatch_com_progid(self, preferred: Optional[str] = None) -> tuple[Any, str]:
        """Ilk basarili ProgID ile Dispatch; (com, used_progid)."""
        try:
            import win32com.client  # type: ignore
        except ImportError as e:
            raise LogoObjectDisabled(
                "pywin32 yok. pip install pywin32 (Windows). "
                "Frozen ExfinApi: pywin32 gomulu olmali."
            ) from e
        dll = getattr(self.settings, "logo_object_dll_path", "") or ""
        last: Optional[BaseException] = None
        for pid in self._progid_try_list(preferred):
            try:
                com = win32com.client.Dispatch(pid)
                logger.info("Logo Object COM: %s", pid)
                return com, pid
            except Exception as e:
                last = e
                logger.debug("Dispatch(%s) failed: %s", pid, e)
        raise LogoObjectDisabled(
            self._com_dispatch_hint(last or RuntimeError("Dispatch failed"), dll)
        ) from last

    def _session_hours(self) -> float:
        try:
            return max(0.0, float(getattr(self.settings, "logo_object_session_hours", 6) or 0))
        except (TypeError, ValueError):
            return 6.0

    def _max_memory_mb(self) -> int:
        try:
            return max(0, int(getattr(self.settings, "logo_object_max_memory_mb", 1024) or 0))
        except (TypeError, ValueError):
            return 1024

    def _lobjects_working_set_mb(self) -> float:
        if not sys.platform.startswith("win"):
            return 0.0
        try:
            flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
            out = subprocess.check_output(
                ["tasklist", "/FI", "IMAGENAME eq LObjects.exe", "/FO", "CSV", "/NH"],
                timeout=8,
                stderr=subprocess.DEVNULL,
                text=True,
                creationflags=flags,
            )
        except Exception:
            return 0.0
        total_kb = 0.0
        for line in (out or "").splitlines():
            parts = [p.strip().strip('"') for p in line.split(",")]
            if len(parts) < 5:
                continue
            mem = parts[-1].replace(".", "").replace(" K", "").replace("K", "").strip()
            try:
                total_kb += float(mem)
            except ValueError:
                continue
        return total_kb / 1024.0

    def _logout_com(self, reason: str) -> None:
        com = self._com
        self._com = None
        self._com_started_at = 0.0
        self._last_recycle_reason = reason
        if com is None:
            return
        logger.info("Logo Object oturumu kapatılıyor: %s", reason)
        for bye in ("CompanyLogout", "Logout", "Disconnect", "Close", "Quit"):
            fn = getattr(com, bye, None)
            if callable(fn):
                try:
                    fn()
                except Exception:
                    pass

    def _recycle_due_reason(self, force: bool = False, reason: str = "") -> str:
        if self._com is None:
            return ""
        hours = self._session_hours()
        age_h = (
            (time.time() - self._com_started_at) / 3600.0 if self._com_started_at else 0.0
        )
        mem_mb = self._lobjects_working_set_mb()
        max_mb = self._max_memory_mb()
        if force:
            return reason or "force"
        if hours > 0 and age_h >= hours:
            return f"session_hours>={hours:g}"
        if max_mb > 0 and mem_mb >= max_mb:
            return f"memory_mb>={max_mb} ({mem_mb:.0f})"
        return ""

    def recycle_if_needed(self, force: bool = False, reason: str = "") -> bool:
        due_reason = self._recycle_pending or self._recycle_due_reason(force, reason)
        if not due_reason:
            return False
        with self._com_lock:
            if self._com_busy > 0:
                self._recycle_pending = due_reason
                logger.info(
                    "Logo Object recycle iş bitince yapılacak: %s",
                    due_reason,
                )
                return False
        self._logout_com(due_reason)
        self._recycle_pending = ""
        return True

    def recycle_after_idle(self, reopen: bool = True) -> bool:
        """Süren iş yoksa Logout; reopen=True ise oturumu yeniden aç."""
        recycled = self.recycle_if_needed()
        if recycled and reopen:
            self.reopen_after_recycle()
        return recycled

    def reopen_after_recycle(self) -> None:
        if not self.enabled or self._resolve_mode() != "com":
            return
        if not sys.platform.startswith("win"):
            return
        try:
            com = self._ensure_com()
            firm = str(self.settings.logo_object_firm_no or "001")
            per = str(self.settings.logo_object_period or "01")
            self._com_login(com, firm, per)
            logger.info("Logo Object oturumu yeniden açıldı")
        except Exception as e:
            logger.warning("Logo Object yeniden açılamadı: %s", e)

    def _begin_com_job(self) -> None:
        with self._com_lock:
            idle = self._com_busy == 0
        if idle:
            self.recycle_if_needed()
        with self._com_lock:
            self._com_busy += 1

    def _end_com_job(self) -> None:
        with self._com_lock:
            self._com_busy = max(0, self._com_busy - 1)
            idle = self._com_busy == 0
        if idle:
            self.recycle_after_idle(reopen=True)

    def _ensure_com(self) -> Any:
        if self._com is not None:
            return self._com
        self._com, used = self._dispatch_com_progid()
        self._com_started_at = time.time()
        if used and used != (self.settings.logo_object_progid or "").strip():
            logger.info(
                "Logo Object ProgID fallback: %s → %s",
                self.settings.logo_object_progid,
                used,
            )
        return self._com

    async def _run_http(
        self,
        *,
        operation: str,
        firm_no: str,
        period: str,
        payload: dict[str, Any],
    ) -> LogoObjectResponse:
        import httpx

        base = (self.settings.logo_object_http_url or "").strip()
        if not base:
            raise LogoObjectDisabled("LOGO_OBJECT_HTTP_URL not set")
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        token = (self.settings.logo_object_http_token or "").strip()
        if token:
            headers["Authorization"] = f"Bearer {token}"
        body = {
            "operation": operation,
            "firm_no": firm_no,
            "period": period,
            "payload": payload,
        }
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(self.settings.logo_object_timeout_sec)
            ) as client:
                resp = await client.post(base, json=body, headers=headers)
        except Exception as e:
            return LogoObjectResponse(
                success=False,
                operation=operation,
                data=None,
                message=f"Logo Object HTTP bridge failed: {e}",
                enabled=True,
                write_enabled=self.write_enabled,
            )
        if resp.status_code >= 400:
            return LogoObjectResponse(
                success=False,
                operation=operation,
                data=None,
                message=f"HTTP {resp.status_code}: {resp.text[:500]}",
                enabled=True,
                write_enabled=self.write_enabled,
            )
        try:
            data = resp.json()
        except Exception:
            data = {"raw": resp.text}
        return LogoObjectResponse(
            success=True,
            operation=operation,
            data=_safe_serialize(data),
            message="ok",
            enabled=True,
            write_enabled=self.write_enabled,
        )

    def _run_exe(self, envelope: dict[str, Any]) -> Any:
        exe = (self.settings.logo_object_exe_path or "").strip()
        if not exe:
            raise LogoObjectDisabled("LOGO_OBJECT_EXE_PATH not set")
        path = Path(exe)
        if not path.is_file():
            raise LogoObjectDisabled(f"Logo Object exe not found: {exe}")

        # Protokol: JSON satırı stdin → JSON stdout (müşteri Runtime'ına göre uyarlanır)
        payload = json.dumps(envelope, ensure_ascii=False).encode("utf-8")
        try:
            proc = subprocess.run(
                [str(path), "--json"],
                input=payload,
                capture_output=True,
                timeout=self.settings.logo_object_timeout_sec,
                check=False,
            )
        except subprocess.TimeoutExpired as e:
            raise LogoObjectDisabled("Logo Object exe timed out") from e
        except Exception as e:
            raise LogoObjectDisabled(f"Logo Object exe failed: {e}") from e

        if proc.returncode != 0:
            err = (proc.stderr or proc.stdout or b"").decode("utf-8", errors="replace")
            raise LogoObjectDisabled(
                f"Logo Object exe exit {proc.returncode}: {err[:500]}"
            )
        out = (proc.stdout or b"").decode("utf-8", errors="replace").strip()
        if not out:
            return {"ok": True, "raw": ""}
        try:
            return json.loads(out)
        except json.JSONDecodeError:
            return {"raw": out}

    def probe_login(
        self,
        *,
        username: str,
        password: str,
        firm_no: str = "001",
        period: str = "01",
        progid: Optional[str] = None,
    ) -> dict[str, Any]:
        """Setup / admin: COM Login ile kullanici-sifre dogrula (yazma yok)."""
        from app.logo_object_log import log_object_event

        if sys.platform != "win32":
            err = "Logo Object COM yalnizca Windows'ta."
            log_object_event(
                "ERROR", err, op="probe_login", success=False, error=err
            )
            return {"ok": False, "error": err}
        user = (username or "").strip()
        if not user or password is None or password == "":
            err = "Logo kullanici ve sifre zorunlu."
            log_object_event(
                "ERROR", err, op="probe_login", success=False, error=err
            )
            return {"ok": False, "error": err}
        firm = (firm_no or "001").strip() or "001"
        per = (period or "01").strip() or "01"
        preferred = (
            progid or self.settings.logo_object_progid or "UnityObjects.UnityApplication"
        ).strip()
        dll = getattr(self.settings, "logo_object_dll_path", "") or ""
        com = None
        pid = preferred
        try:
            com, pid = self._dispatch_com_progid(preferred)
        except LogoObjectDisabled as e:
            err = str(e)
            log_object_event(
                "ERROR",
                err,
                op="probe_login",
                firm_no=firm,
                period=per,
                username=user,
                progid=preferred,
                success=False,
                error=err,
                detail={"dll_path": dll or None, "python_bits": struct.calcsize("P") * 8},
                exc=e,
            )
            return {
                "ok": False,
                "error": err,
                "progid": preferred,
                "dll_path": dll or None,
                "python_bits": struct.calcsize("P") * 8,
            }
        used = None
        last_err = ""
        raw = None
        try:
            for login_name in ("Login", "Connect", "Open"):
                login_fn = getattr(com, login_name, None)
                if not callable(login_fn):
                    continue
                try:
                    raw = login_fn(user, password, firm, per)
                    used = login_name
                    break
                except TypeError:
                    try:
                        # docs.logo: Login(user, pass, firm) — 3 arg
                        raw = login_fn(user, password, firm)
                        used = login_name + "(3arg)"
                        break
                    except TypeError:
                        try:
                            raw = login_fn()
                            used = login_name + "(noargs)"
                            break
                        except Exception as e2:
                            last_err = f"{login_name}: {e2}"
                except Exception as e:
                    last_err = f"{login_name}: {e}"
            if used is None:
                err = last_err or "Login/Connect/Open yok veya basarisiz"
                log_object_event(
                    "ERROR",
                    err,
                    op="probe_login",
                    firm_no=firm,
                    period=per,
                    username=user,
                    progid=pid,
                    success=False,
                    error=err,
                )
                return {"ok": False, "error": err, "progid": pid}
            if raw is False or (isinstance(raw, str) and raw.lower() == "false"):
                err = f"{used} return=False (kullanici/sifre veya firma?)"
                log_object_event(
                    "ERROR",
                    err,
                    op="probe_login",
                    firm_no=firm,
                    period=per,
                    username=user,
                    progid=pid,
                    success=False,
                    error=err,
                    detail={"method": used},
                )
                return {
                    "ok": False,
                    "error": err,
                    "progid": pid,
                    "method": used,
                }
            msg = f"OK Object {used} ProgID={pid} firm={firm}/{per}"
            log_object_event(
                "INFO",
                msg,
                op="probe_login",
                firm_no=firm,
                period=per,
                username=user,
                progid=pid,
                success=True,
                detail={"method": used},
            )
            return {
                "ok": True,
                "method": used,
                "progid": pid,
                "firm_no": firm,
                "period": per,
                "username": user,
                "return": _safe_serialize(raw),
                "message": msg,
            }
        finally:
            for bye in ("Logout", "Disconnect", "Close", "Quit"):
                fn = getattr(com, bye, None) if com is not None else None
                if callable(fn):
                    try:
                        fn()
                    except Exception:
                        pass

    def verify_user_login(
        self,
        *,
        username: str,
        password: str,
        firm_no: str = "001",
        period: str = "01",
        progid: Optional[str] = None,
    ) -> dict[str, Any]:
        """
        Hub login: COM Login(user, pass, firm[, period]) ile ERP sifresini dogrula.
        probe_login'deki no-args yedegi yok — aksi halde sifre kontrolu atlanir.
        """
        from app.logo_object_log import log_object_event

        if sys.platform != "win32":
            return {"ok": False, "error": "Logo Object COM yalnizca Windows'ta."}
        user = (username or "").strip()
        if not user or password is None or str(password).strip() == "":
            return {"ok": False, "error": "Logo kullanici ve sifre zorunlu."}
        firm = (firm_no or "001").strip() or "001"
        per = (period or "01").strip() or "01"
        preferred = (
            progid or self.settings.logo_object_progid or "UnityObjects.UnityApplication"
        ).strip()

        firm_args: list[Any] = [firm]
        if firm.isdigit():
            firm_args = [int(firm), firm, str(int(firm))]
        per_args: list[Any] = [per]
        if per.isdigit():
            per_args = [int(per), per, str(int(per))]

        com = None
        pid = preferred
        initialized = False
        try:
            try:
                import pythoncom  # type: ignore

                pythoncom.CoInitialize()
                initialized = True
            except Exception:
                initialized = False
            try:
                com, pid = self._dispatch_com_progid(preferred)
            except LogoObjectDisabled as e:
                err = str(e)
                log_object_event(
                    "ERROR",
                    err,
                    op="verify_user_login",
                    firm_no=firm,
                    period=per,
                    username=user,
                    progid=preferred,
                    success=False,
                    error=err,
                )
                return {"ok": False, "error": err, "progid": preferred}

            last_err = ""
            with self._com_lock:
                for login_name in ("Login", "Connect"):
                    login_fn = getattr(com, login_name, None)
                    if not callable(login_fn):
                        continue
                    for firm_arg in firm_args:
                        for per_arg in per_args:
                            try:
                                raw = login_fn(user, password, firm_arg, per_arg)
                            except TypeError:
                                continue
                            except Exception as e:
                                last_err = f"{login_name}: {e}"
                                continue
                            if _com_login_rejected(raw):
                                last_err = f"{login_name} kullanici/sifre reddetti"
                                continue
                            msg = (
                                f"OK Object {login_name}(4arg) ProgID={pid} "
                                f"firm={firm}/{per}"
                            )
                            log_object_event(
                                "INFO",
                                msg,
                                op="verify_user_login",
                                firm_no=firm,
                                period=per,
                                username=user,
                                progid=pid,
                                success=True,
                                detail={"method": login_name + "(4arg)"},
                            )
                            return {
                                "ok": True,
                                "method": login_name + "(4arg)",
                                "progid": pid,
                                "firm_no": firm,
                                "period": per,
                                "username": user,
                            }
                        try:
                            raw = login_fn(user, password, firm_arg)
                        except TypeError:
                            continue
                        except Exception as e:
                            last_err = f"{login_name}: {e}"
                            continue
                        if _com_login_rejected(raw):
                            last_err = f"{login_name} kullanici/sifre reddetti"
                            continue
                        msg = f"OK Object {login_name}(3arg) ProgID={pid} firm={firm}"
                        log_object_event(
                            "INFO",
                            msg,
                            op="verify_user_login",
                            firm_no=firm,
                            period=per,
                            username=user,
                            progid=pid,
                            success=True,
                            detail={"method": login_name + "(3arg)"},
                        )
                        return {
                            "ok": True,
                            "method": login_name + "(3arg)",
                            "progid": pid,
                            "firm_no": firm,
                            "period": per,
                            "username": user,
                        }
            err = last_err or "Login kullanici/sifre dogrulanamadi"
            log_object_event(
                "ERROR",
                err,
                op="verify_user_login",
                firm_no=firm,
                period=per,
                username=user,
                progid=pid,
                success=False,
                error=err,
            )
            return {"ok": False, "error": err, "progid": pid}
        finally:
            for bye in ("Logout", "Disconnect", "Close", "Quit"):
                fn = getattr(com, bye, None) if com is not None else None
                if callable(fn):
                    try:
                        fn()
                    except Exception:
                        pass
            if initialized:
                try:
                    import pythoncom  # type: ignore

                    pythoncom.CoUninitialize()
                except Exception:
                    pass

    def _com_login(self, com: Any, firm: str, per: str) -> None:
        from app.logo_object_log import log_object_event

        user = self.settings.logo_object_username or ""
        password = self.settings.logo_object_password or ""
        for login_name in ("Login", "Connect", "Open"):
            login_fn = getattr(com, login_name, None)
            if callable(login_fn):
                try:
                    login_fn(user, password, firm, per)
                except TypeError:
                    try:
                        login_fn(user, password, firm)
                    except TypeError:
                        try:
                            login_fn()
                        except Exception:
                            pass
                except Exception as e:
                    logger.warning("Logo Object %s: %s", login_name, e)
                    log_object_event(
                        "WARNING",
                        f"COM {login_name} failed",
                        op="com_login",
                        firm_no=firm,
                        period=per,
                        username=user,
                        progid=self.settings.logo_object_progid or "",
                        success=False,
                        error=str(e),
                        exc=e,
                    )
                break

    def _dispatch_com(
        self,
        com: Any,
        op: str,
        payload: dict[str, Any],
        firm: str,
        per: str,
    ) -> Any:
        if op in {"open_firm", "open"}:
            return {"firm_no": firm, "period": per, "opened": True}
        if op in {"execute_script", "run_script", "script"}:
            script = payload.get("script") or payload.get("code") or ""
            fn = getattr(com, "ExecuteScript", None) or getattr(com, "RunScript", None)
            if not callable(fn):
                raise AttributeError("ExecuteScript/RunScript not found on COM object")
            return fn(script)
        if op in {"get_table", "table"}:
            name = payload.get("name") or payload.get("table")
            fn = getattr(com, "GetTable", None) or getattr(com, "Table", None)
            if not callable(fn):
                raise AttributeError("GetTable not found on COM object")
            return fn(name)
        if op in {"get_object", "object"}:
            name = payload.get("name") or payload.get("object")
            fn = getattr(com, "GetObject", None) or getattr(com, "Object", None)
            if not callable(fn):
                raise AttributeError("GetObject not found on COM object")
            return fn(name)
        if op in {"create_document", "document"}:
            return self._com_create_document(com, payload)
        if op == "custom":
            method = payload.get("method")
            args = payload.get("args") or []
            kwargs = payload.get("kwargs") or {}
            fn = getattr(com, method, None)
            if not callable(fn):
                raise AttributeError(f"COM method not found: {method}")
            return fn(*args, **kwargs) if kwargs else fn(*args)
        # Allowlisted unknown op name → COM method
        fn = getattr(com, op, None)
        if not callable(fn):
            raise AttributeError(f"Unknown Logo Object operation: {op}")
        return fn(**payload) if payload else fn()

    def _com_create_document(self, com: Any, payload: dict[str, Any]) -> Any:
        doc_type = self._normalize_document_type(
            str(payload.get("type") or payload.get("document_type") or "")
        )
        fn = getattr(com, "NewDocument", None) or getattr(com, "CreateDocument", None)
        if not callable(fn):
            raise AttributeError("NewDocument/CreateDocument not found")
        doc = fn(doc_type)
        xml = payload.get("xml")
        if xml and doc is not None:
            for setter in ("LoadFromXML", "LoadXML", "ImportXML", "SetXML"):
                set_fn = getattr(doc, setter, None)
                if callable(set_fn):
                    set_fn(xml)
                    break
        data = payload.get("data")
        if isinstance(data, dict) and doc is not None:
            for key, val in data.items():
                try:
                    if hasattr(doc, key):
                        setattr(doc, key, val)
                except Exception:
                    pass
        if payload.get("post") and doc is not None:
            for post_name in ("Post", "Apply", "Save", "Update"):
                post_fn = getattr(doc, post_name, None)
                if callable(post_fn):
                    post_fn()
                    break
        return {
            "document_type": doc_type,
            "posted": bool(payload.get("post")),
            "result": _safe_serialize(doc),
        }

    async def create_document(
        self,
        body: CreateDocumentRequest,
        *,
        firm_no: Optional[str] = None,
        period: Optional[str] = None,
    ) -> CreateDocumentResponse:
        """Güvenli belge oluşturma — yazma flag + tip allowlist."""
        self._ensure_runtime()
        self._ensure_write()
        doc_type = self._normalize_document_type(body.document_type)
        firm = firm_no or body.firm_no or self.settings.logo_object_firm_no
        per = period or body.period or self.settings.logo_object_period
        payload = {
            "type": doc_type,
            "document_type": doc_type,
            "xml": body.xml,
            "data": body.data,
            "post": body.post,
        }
        req = LogoObjectRequest(
            operation="create_document",
            firm_no=firm,
            period=per,
            payload=payload,
        )
        resp = await self.execute(req, firm_no=firm, period=per)
        try:
            from app.logo_object_log import log_object_event

            log_object_event(
                "INFO" if resp.success else "ERROR",
                resp.message or ("create_document " + ("ok" if resp.success else "fail")),
                op="create_document",
                firm_no=firm or "",
                period=per or "",
                username=self.settings.logo_object_username or "",
                progid=self.settings.logo_object_progid or "",
                mode=self._resolve_mode(),
                success=bool(resp.success),
                error=None if resp.success else (resp.message or "fail"),
                detail={"document_type": doc_type},
            )
        except Exception:
            pass
        return CreateDocumentResponse(
            success=resp.success,
            operation="create_document",
            document_type=doc_type,
            data=resp.data,
            message=resp.message,
            enabled=resp.enabled,
            write_enabled=self.write_enabled,
            firm_no=firm,
            period=per,
        )

    async def execute(
        self,
        body: LogoObjectRequest,
        *,
        firm_no: Optional[str] = None,
        period: Optional[str] = None,
    ) -> LogoObjectResponse:
        mode = self._ensure_runtime()
        firm = firm_no or body.firm_no or self.settings.logo_object_firm_no
        per = period or body.period or self.settings.logo_object_period
        op = (body.operation or "").strip()
        payload = body.payload or {}

        try:
            self._ensure_operation_allowed(op, payload)
        except (
            LogoObjectWriteDisabled,
            LogoObjectReadDisabled,
            ValueError,
        ) as e:
            try:
                from app.logo_object_log import log_object_event

                log_object_event(
                    "WARNING",
                    str(e),
                    op=op,
                    firm_no=firm or "",
                    period=per or "",
                    success=False,
                    error=str(e),
                    mode=mode,
                )
            except Exception:
                pass
            return LogoObjectResponse(
                success=False,
                operation=op,
                data=None,
                message=str(e),
                enabled=True,
                write_enabled=self.write_enabled,
            )

        kind = self._classify_operation(op)
        use_write_slot = kind == "write" or (
            kind == "unknown" and self.write_enabled
        )

        async def _run() -> LogoObjectResponse:
            return await self._execute_unlocked(
                mode=mode,
                op=op,
                firm=firm,
                per=per,
                payload=payload,
            )

        if use_write_slot:
            try:
                async with self.write_slot():
                    return await _run()
            except LogoObjectBusy as e:
                return LogoObjectResponse(
                    success=False,
                    operation=op,
                    data=None,
                    message=str(e),
                    enabled=True,
                    write_enabled=self.write_enabled,
                )
        return await _run()

    async def _execute_unlocked(
        self,
        *,
        mode: str,
        op: str,
        firm: str,
        per: str,
        payload: dict[str, Any],
    ) -> LogoObjectResponse:
        if mode == "stub":
            return LogoObjectResponse(
                success=True,
                operation=op,
                data={
                    "stub": True,
                    "firm_no": firm,
                    "period": per,
                    "payload": payload,
                    "write_enabled": self.write_enabled,
                    "hint": "Set LOGO_OBJECT_MODE=com|exe|http for real calls",
                },
                message="stub ok (no COM/EXE invoked)",
                enabled=True,
                write_enabled=self.write_enabled,
            )

        if mode == "http":
            return await self._run_http(
                operation=op,
                firm_no=firm,
                period=per,
                payload=payload,
            )

        if mode == "exe":
            try:
                result = self._run_exe(
                    {
                        "operation": op,
                        "firm_no": firm,
                        "period": per,
                        "username": self.settings.logo_object_username,
                        "password": self.settings.logo_object_password,
                        "payload": payload,
                    }
                )
                return LogoObjectResponse(
                    success=True,
                    operation=op,
                    data=_safe_serialize(result),
                    message="ok",
                    enabled=True,
                    write_enabled=self.write_enabled,
                )
            except LogoObjectDisabled as e:
                return LogoObjectResponse(
                    success=False,
                    operation=op,
                    data=None,
                    message=str(e),
                    enabled=True,
                    write_enabled=self.write_enabled,
                )

        # COM path — süren iş varken Logout yok; iş bitince gerekirse kapat + yeniden aç
        self._begin_com_job()
        try:
            com = self._ensure_com()
            self._com_login(com, firm, per)

            try:
                result = self._dispatch_com(com, op, payload, firm, per)
                return LogoObjectResponse(
                    success=True,
                    operation=op,
                    data=_safe_serialize(result),
                    message="ok",
                    enabled=True,
                    write_enabled=self.write_enabled,
                )
            except LogoObjectDisabled:
                raise
            except LogoObjectWriteDisabled as e:
                return LogoObjectResponse(
                    success=False,
                    operation=op,
                    data=None,
                    message=str(e),
                    enabled=True,
                    write_enabled=self.write_enabled,
                )
            except Exception as e:
                logger.exception("Logo Object operation failed: %s", op)
                try:
                    from app.logo_object_log import log_object_event

                    log_object_event(
                        "ERROR",
                        f"operation failed: {op}",
                        op=op,
                        firm_no=firm,
                        period=per,
                        username=self.settings.logo_object_username or "",
                        progid=self.settings.logo_object_progid or "",
                        mode=self._resolve_mode(),
                        success=False,
                        error=str(e),
                        exc=e,
                    )
                except Exception:
                    pass
                return LogoObjectResponse(
                    success=False,
                    operation=op,
                    data=None,
                    message=str(e),
                    enabled=True,
                    write_enabled=self.write_enabled,
                )
        finally:
            self._end_com_job()


def _safe_serialize(value: Any) -> Any:
    if value is None or isinstance(value, (bool, int, float, str)):
        return value
    if isinstance(value, (list, tuple)):
        return [_safe_serialize(v) for v in value]
    if isinstance(value, dict):
        return {str(k): _safe_serialize(v) for k, v in value.items()}
    for attr in ("Value", "Text", "Name", "Code"):
        if hasattr(value, attr):
            try:
                return _safe_serialize(getattr(value, attr))
            except Exception:
                pass
    return str(value)


_adapter: Optional[LogoObjectAdapter] = None


def get_logo_object_adapter() -> LogoObjectAdapter:
    global _adapter
    if _adapter is None:
        _adapter = LogoObjectAdapter()
    else:
        _adapter.settings = get_settings()
    return _adapter
