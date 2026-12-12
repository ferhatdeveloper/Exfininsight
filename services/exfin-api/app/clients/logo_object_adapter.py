"""
Opsiyonel Logo Object adaptörü.

- Varsayılan: LOGO_OBJECT_ENABLED=false → tüm ERP işleri MSSQL REST API üzerinden
- Windows'ta açılınca: COM (progid) veya EXE subprocess (LOGO_OBJECT_EXE_PATH)
- Mac/Linux: import-safe; enabled olsa bile net hata döner

Hook noktaları (Windows):
  - COM: win32com.client.Dispatch(LOGO_OBJECT_PROGID)  örn. Logo.Object / UnityAppServer
  - EXE: LOGO_OBJECT_EXE_PATH + JSON stdin/stdout protokolü (dokümante stub)
"""

from __future__ import annotations

import json
import logging
import subprocess
import sys
from pathlib import Path
from typing import Any, Optional

from app.config import Settings, get_settings
from app.models.schemas import LogoObjectRequest, LogoObjectResponse

logger = logging.getLogger(__name__)


class LogoObjectDisabled(Exception):
    """Logo Object kapalı veya bu host'ta kullanılamıyor."""


class LogoObjectAdapter:
    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self._com: Any = None

    @property
    def enabled(self) -> bool:
        return bool(self.settings.logo_object_enabled)

    @property
    def available(self) -> bool:
        if not self.enabled:
            return False
        mode = self._resolve_mode()
        if mode in {"stub", "http"}:
            return True
        return sys.platform.startswith("win")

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
        return {
            "enabled": self.enabled,
            "platform": sys.platform,
            "available": self.available,
            "mode": mode,
            "progid": self.settings.logo_object_progid,
            "dll_path": getattr(self.settings, "logo_object_dll_path", "") or None,
            "exe_path": self.settings.logo_object_exe_path or None,
            "http_url": self.settings.logo_object_http_url or None,
            "message": (
                "Logo Object aktif."
                if self.available and self.enabled
                else (
                    "Logo Object kapalı (LOGO_OBJECT_ENABLED=false). "
                    "Birincil yol: MSSQL (/api/v1/database/*)."
                    if not self.enabled
                    else "Logo Object: Windows COM/EXE, HTTP sidecar veya mode=stub."
                )
            ),
        }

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
                "Use /api/v1/database/execute (MSSQL) instead."
            )
        mode = self._resolve_mode()
        if mode in {"stub", "http"}:
            return mode
        if not sys.platform.startswith("win") and mode in {"com", "exe"}:
            raise LogoObjectDisabled(
                "Logo Object COM/EXE requires Windows with Logo Object Runtime."
            )
        return mode

    def _ensure_com(self) -> Any:
        if self._com is not None:
            return self._com
        try:
            import win32com.client  # type: ignore
        except ImportError as e:
            raise LogoObjectDisabled(
                "pywin32 not installed. pip install pywin32 (Windows)."
            ) from e
        try:
            self._com = win32com.client.Dispatch(self.settings.logo_object_progid)
            logger.info("Logo Object COM: %s", self.settings.logo_object_progid)
        except Exception as e:
            raise LogoObjectDisabled(
                f"Failed to Dispatch({self.settings.logo_object_progid}): {e}"
            ) from e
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
            )
        if resp.status_code >= 400:
            return LogoObjectResponse(
                success=False,
                operation=operation,
                data=None,
                message=f"HTTP {resp.status_code}: {resp.text[:500]}",
                enabled=True,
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

        if mode == "stub":
            return LogoObjectResponse(
                success=True,
                operation=op,
                data={
                    "stub": True,
                    "firm_no": firm,
                    "period": per,
                    "payload": payload,
                    "hint": "Set LOGO_OBJECT_MODE=com|exe|http for real calls",
                },
                message="stub ok (no COM/EXE invoked)",
                enabled=True,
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
                )
            except LogoObjectDisabled as e:
                return LogoObjectResponse(
                    success=False,
                    operation=op,
                    data=None,
                    message=str(e),
                    enabled=True,
                )

        # COM path
        com = self._ensure_com()
        for login_name in ("Login", "Connect", "Open"):
            login_fn = getattr(com, login_name, None)
            if callable(login_fn):
                try:
                    login_fn(
                        self.settings.logo_object_username or "",
                        self.settings.logo_object_password or "",
                        firm,
                        per,
                    )
                except TypeError:
                    try:
                        login_fn()
                    except Exception:
                        pass
                except Exception as e:
                    logger.warning("Logo Object %s: %s", login_name, e)
                break

        try:
            result: Any = None
            if op in {"open_firm", "open"}:
                result = {"firm_no": firm, "period": per, "opened": True}
            elif op in {"execute_script", "run_script", "script"}:
                script = payload.get("script") or payload.get("code") or ""
                fn = getattr(com, "ExecuteScript", None) or getattr(com, "RunScript", None)
                if not callable(fn):
                    raise AttributeError("ExecuteScript/RunScript not found on COM object")
                result = fn(script)
            elif op in {"get_table", "table"}:
                name = payload.get("name") or payload.get("table")
                fn = getattr(com, "GetTable", None) or getattr(com, "Table", None)
                if not callable(fn):
                    raise AttributeError("GetTable not found on COM object")
                result = fn(name)
            elif op in {"get_object", "object"}:
                name = payload.get("name") or payload.get("object")
                fn = getattr(com, "GetObject", None) or getattr(com, "Object", None)
                if not callable(fn):
                    raise AttributeError("GetObject not found on COM object")
                result = fn(name)
            elif op in {"create_document", "document"}:
                doc_type = payload.get("type") or payload.get("document_type")
                fn = getattr(com, "NewDocument", None) or getattr(com, "CreateDocument", None)
                if not callable(fn):
                    raise AttributeError("NewDocument/CreateDocument not found")
                result = fn(doc_type)
            elif op == "custom":
                method = payload.get("method")
                args = payload.get("args") or []
                kwargs = payload.get("kwargs") or {}
                if not method:
                    raise ValueError("custom operation requires payload.method")
                fn = getattr(com, method, None)
                if not callable(fn):
                    raise AttributeError(f"COM method not found: {method}")
                result = fn(*args, **kwargs) if kwargs else fn(*args)
            else:
                fn = getattr(com, op, None)
                if not callable(fn):
                    raise AttributeError(f"Unknown Logo Object operation: {op}")
                result = fn(**payload) if payload else fn()

            return LogoObjectResponse(
                success=True,
                operation=op,
                data=_safe_serialize(result),
                message="ok",
                enabled=True,
            )
        except LogoObjectDisabled:
            raise
        except Exception as e:
            logger.exception("Logo Object operation failed: %s", op)
            return LogoObjectResponse(
                success=False,
                operation=op,
                data=None,
                message=str(e),
                enabled=True,
            )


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
    return _adapter
