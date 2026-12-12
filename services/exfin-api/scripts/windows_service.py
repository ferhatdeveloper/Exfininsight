"""
pywin32 Windows Service sarmalayıcı.

Kurulum (Yönetici PowerShell):
  python scripts/windows_service.py install
  python scripts/windows_service.py start

Kaldırma:
  python scripts/windows_service.py stop
  python scripts/windows_service.py remove

Not: NSSM tercih ediyorsanız install-windows-service.ps1 kullanın.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

# services/exfin-api kökünü path'e ekle
_ROOT = Path(__file__).resolve().parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))
os.chdir(_ROOT)

try:
    import servicemanager
    import win32event
    import win32service
    import win32serviceutil
except ImportError as e:
    raise SystemExit(
        "pywin32 gerekli (yalnızca Windows). pip install pywin32\n" + str(e)
    ) from e


class ExfinApiService(win32serviceutil.ServiceFramework):
    _svc_name_ = "ExfinApi"
    _svc_display_name_ = "EXFIN Insight API"
    _svc_description_ = "EXFIN Insight FastAPI — LOGO MSSQL / opsiyonel Logo Object"

    def __init__(self, args):
        win32serviceutil.ServiceFramework.__init__(self, args)
        self.stop_event = win32event.CreateEvent(None, 0, 0, None)
        self._server = None

    def SvcStop(self):
        self.ReportServiceStatus(win32service.SERVICE_STOP_PENDING)
        win32event.SetEvent(self.stop_event)
        if self._server is not None:
            self._server.should_exit = True

    def SvcDoRun(self):
        servicemanager.LogMsg(
            servicemanager.EVENTLOG_INFORMATION_TYPE,
            servicemanager.PYS_SERVICE_STARTED,
            (self._svc_name_, ""),
        )
        self.main()

    def main(self):
        import uvicorn
        from app.config import get_settings

        settings = get_settings()
        self._svc_name_ = settings.service_name
        config = uvicorn.Config(
            "app.main:app",
            host=settings.host,
            port=settings.port,
            log_level=settings.log_level.lower(),
        )
        self._server = uvicorn.Server(config)
        self._server.run()


if __name__ == "__main__":
    if len(sys.argv) == 1:
        servicemanager.Initialize()
        servicemanager.PrepareToHostSingle(ExfinApiService)
        servicemanager.StartServiceCtrlDispatcher()
    else:
        win32serviceutil.HandleCommandLine(ExfinApiService)
