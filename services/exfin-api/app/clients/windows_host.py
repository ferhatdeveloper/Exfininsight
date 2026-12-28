"""Windows host admin: oturum, yeniden başlatma, yerel şifre, program, performans, servis.

LocalSystem (NSSM varsayılanı) bu çağrılar için yeterli haklara sahiptir.
Windows dışında tüm işlemler açık hata döner; Mac/Linux'ta no-op.
Parola asla loglanmaz.
"""

from __future__ import annotations

import logging
import os
import platform
import re
import shutil
import subprocess
import sys
import threading
import time
from typing import Any, Optional

logger = logging.getLogger(__name__)

_IS_WINDOWS = sys.platform == "win32"

# Yerleşik / servis hesapları — şifre değişimi ve oturum kapatma hedefi olamaz
_BLOCKED_ACCOUNTS = frozenset(
    {
        "system",
        "localsystem",
        "local service",
        "network service",
        "localservice",
        "networkservice",
        "nt authority\\system",
        "nt authority\\local service",
        "nt authority\\network service",
    }
)

_USERNAME_RE = re.compile(
    r"^(?:[A-Za-z0-9._-]+\\)?[A-Za-z0-9._$ -]{1,64}$"
)

_SERVICE_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._+\-()]{0,255}$")

# API sürecinin kendisi — stop/restart HTTP yanıtından sonra zamanlanır
_API_SELF_SERVICES = frozenset({"exfinapi", "exfininsightapi"})
# Ürün servisleri: kritik OS sayılmaz; yine de confirm=true gerekir
_APP_SERVICES = frozenset(
    {"exfinapi", "exfininsightapi", "exfinapiworker", "exfincloudflared"}
)
# Durdurulursa kutu / ağ / oturum düşebilir — ek confirm_critical
_CRITICAL_OS_SERVICES = frozenset(
    {
        "rpcss",
        "rpceptemapper",
        "dcomlaunch",
        "lsm",
        "samss",
        "eventlog",
        "plugplay",
        "power",
        "winmgmt",
        "dhcp",
        "dnscache",
        "nsi",
        "schedule",
        "profsvc",
        "usermanager",
        "brokerinfrastructure",
        "systemeventsbroker",
        "coremessagingregistrar",
        "windefend",
        "mpssvc",
        "bfe",
        "lanmanserver",
        "lanmanworkstation",
        "netlogon",
        "gpsvc",
        "cryptsvc",
        "trustedinstaller",
        "wuauserv",
        "w32time",
        "termservice",
        "sessionenv",
        "umrdpservice",
        "lmhosts",
        "nlasvc",
        "netprofm",
        "dhcp",
        "keyiso",
        "vaultsvc",
        "wdiservicehost",
        "wdisystemhost",
        "audioendpointbuilder",
        "audiosrv",
    }
)

_SERVICE_STATES = {
    1: "Stopped",
    2: "StartPending",
    3: "StopPending",
    4: "Running",
    5: "ContinuePending",
    6: "PausePending",
    7: "Paused",
}

_START_TYPES = {
    0: "Boot",
    1: "System",
    2: "Auto",
    3: "Manual",
    4: "Disabled",
}

_CREATE_NO_WINDOW = 0x08000000

# WTS_CONNECTSTATE_CLASS
_WTS_STATES = {
    0: "Active",
    1: "Connected",
    2: "ConnectQuery",
    3: "Shadow",
    4: "Disconnected",
    5: "Idle",
    6: "Listen",
    7: "Reset",
    8: "Down",
    9: "Init",
}

_WTS_USER_NAME = 5
_WTS_WINSTATION_NAME = 6
_WTS_DOMAIN_NAME = 7


class HostAdminError(Exception):
    """Host işlemi başarısız (Windows API / doğrulama)."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def is_windows() -> bool:
    return _IS_WINDOWS


def platform_info() -> dict[str, Any]:
    return {
        "os": sys.platform,
        "windows": _IS_WINDOWS,
        "release": platform.release() if _IS_WINDOWS else platform.system(),
        "hostname": platform.node(),
        "python": platform.python_version(),
    }


def _require_windows() -> None:
    if not _IS_WINDOWS:
        raise HostAdminError(
            "Windows host yönetimi yalnızca Windows API sunucusunda çalışır "
            f"(şu an: {sys.platform}).",
            status_code=501,
        )


def _win_err(prefix: str, code: Optional[int] = None) -> HostAdminError:
    if code is None:
        try:
            import ctypes

            code = int(ctypes.GetLastError() or 0)
        except Exception:
            code = 0
    hint = ""
    if code in (5, 1314):
        hint = (
            " Yetki yetersiz: ExfinApi servisi LocalSystem olmalı "
            "(veya Administrators üyesi bir hesap)."
        )
    return HostAdminError(f"{prefix} (Win32 {code}).{hint}", status_code=403 if code in (5, 1314) else 400)


def normalize_username(raw: str) -> str:
    name = (raw or "").strip()
    if not name or not _USERNAME_RE.match(name):
        raise HostAdminError("Geçersiz Windows kullanıcı adı.")
    if ".." in name or name.startswith("\\") or name.endswith("\\"):
        raise HostAdminError("Geçersiz Windows kullanıcı adı.")
    return name


def account_key(username: str) -> str:
    s = (username or "").strip().lower()
    if "\\" in s:
        s = s.split("\\", 1)[1]
    return s


def is_blocked_account(username: str) -> bool:
    key = account_key(username)
    full = (username or "").strip().lower()
    return key in _BLOCKED_ACCOUNTS or full in _BLOCKED_ACCOUNTS


def current_process_user() -> str:
    try:
        return (os.environ.get("USERNAME") or os.environ.get("USER") or "").strip()
    except Exception:
        return ""


def status() -> dict[str, Any]:
    info = platform_info()
    info.update(
        {
            "ok": True,
            "service_user": current_process_user(),
            "privileges_hint": (
                "NSSM ExfinApi varsayılanı LocalSystem: oturum listeleme/kesme, "
                "yeniden başlatma, yerel şifre, program listesi ve performans için yeterlidir. "
                "Servis kısıtlı bir hesapla çalışıyorsa bu çağrılar Win32 5/1314 döner."
            ),
            "session_zero_protected": True,
            "restart_requires_confirm": True,
            "api_self_services": sorted(_API_SELF_SERVICES),
            "api_self_restart": "delayed_after_response",
        }
    )
    if not _IS_WINDOWS:
        info["ok"] = False
        info["error"] = (
            "Windows host yönetimi yalnızca Windows API sunucusunda çalışır "
            f"(şu an: {sys.platform})."
        )
    return info


def list_sessions() -> dict[str, Any]:
    _require_windows()
    sessions = _wts_list_sessions()
    if sessions is None:
        sessions = _query_user_sessions()
    return {
        "ok": True,
        "count": len(sessions),
        "sessions": sessions,
        "protected_session_ids": [0],
    }


def disconnect_session(session_id: int) -> dict[str, Any]:
    """RDP/konsol oturumunu kes (Task Manager Disconnect). Oturum 0 korunur."""
    _require_windows()
    sid = _validate_session_id(session_id, action="disconnect")
    target = _session_or_raise(sid)
    _wts_disconnect(sid)
    logger.info("host disconnect session_id=%s user=%s", sid, target.get("username") or "-")
    return {"ok": True, "action": "disconnect", "session": target}


def logoff_session(session_id: int) -> dict[str, Any]:
    """Oturumu kapat (sign out). Oturum 0 / servis hesabı korunur."""
    _require_windows()
    sid = _validate_session_id(session_id, action="logoff")
    target = _session_or_raise(sid)
    user = str(target.get("username") or "")
    if user and is_blocked_account(user):
        raise HostAdminError("Servis / SYSTEM oturumu kapatılamaz.", status_code=403)
    _wts_logoff(sid)
    logger.info("host logoff session_id=%s user=%s", sid, user or "-")
    return {"ok": True, "action": "logoff", "session": target}


def restart_server(*, delay_sec: int = 15, comment: str = "") -> dict[str, Any]:
    _require_windows()
    delay = max(5, min(120, int(delay_sec or 15)))
    msg = (comment or "EXFIN API host restart").strip()[:200]
    # shutdown.exe: /r yeniden başlat, /t gecikme, /d p:0:0 planlı diğer
    args = ["shutdown", "/r", "/t", str(delay), "/c", msg, "/d", "p:0:0"]
    completed = _run(args, timeout=15)
    if completed.returncode != 0:
        detail = (completed.stderr or completed.stdout or "").strip() or f"exit {completed.returncode}"
        raise HostAdminError(f"Yeniden başlatma planlanamadı: {detail}", status_code=500)
    logger.warning("host restart scheduled delay_sec=%s", delay)
    return {
        "ok": True,
        "action": "restart",
        "delay_sec": delay,
        "message": f"Sunucu {delay} saniye içinde yeniden başlayacak.",
    }


def list_local_users() -> dict[str, Any]:
    _require_windows()
    users = _net_user_enum()
    return {"ok": True, "count": len(users), "users": users}


def set_local_password(username: str, new_password: str) -> dict[str, Any]:
    """Yerel Windows kullanıcı şifresi. Parola loglanmaz / yanıtta dönülmez."""
    _require_windows()
    name = normalize_username(username)
    if is_blocked_account(name):
        raise HostAdminError("SYSTEM / servis hesabının şifresi değiştirilemez.", status_code=403)
    pwd = new_password if new_password is not None else ""
    if len(pwd) < 1 or len(pwd) > 256:
        raise HostAdminError("Yeni şifre 1–256 karakter olmalı.")
    if "\x00" in pwd:
        raise HostAdminError("Yeni şifre geçersiz karakter içeriyor.")
    local_name = name.split("\\")[-1]
    _net_user_set_password(local_name, pwd)
    logger.info("host password changed user=%s", local_name)
    return {
        "ok": True,
        "action": "password",
        "username": local_name,
        "message": "Yerel kullanıcı şifresi güncellendi.",
    }


def list_installed_programs() -> dict[str, Any]:
    _require_windows()
    programs = _uninstall_registry_programs()
    programs.sort(key=lambda r: (r.get("name") or "").lower())
    return {"ok": True, "count": len(programs), "programs": programs}


def performance_snapshot(*, top: int = 12) -> dict[str, Any]:
    _require_windows()
    n = max(0, min(50, int(top if top is not None else 12)))
    cpu = _cpu_percent(sample_sec=0.18)
    mem = _memory_status()
    disks = _disk_status()
    uptime = _uptime_sec()
    processes = _top_processes(n) if n else []
    return {
        "ok": True,
        "hostname": platform.node(),
        "uptime_sec": uptime,
        "cpu_percent": cpu,
        "memory": mem,
        "disks": disks,
        "top_processes": processes,
    }


def normalize_service_name(raw: str) -> str:
    name = (raw or "").strip()
    if not name or not _SERVICE_NAME_RE.match(name):
        raise HostAdminError("Geçersiz Windows servis adı.")
    if ".." in name:
        raise HostAdminError("Geçersiz Windows servis adı.")
    return name


def service_key(name: str) -> str:
    return (name or "").strip().lower()


def is_api_self_service(name: str) -> bool:
    return service_key(name) in _API_SELF_SERVICES


def is_critical_os_service(name: str) -> bool:
    key = service_key(name)
    if key in _APP_SERVICES:
        return False
    return key in _CRITICAL_OS_SERVICES


def list_windows_services() -> dict[str, Any]:
    _require_windows()
    rows = _enum_services()
    if rows is None:
        rows = _sc_query_services()
    rows.sort(key=lambda r: (r.get("display_name") or r.get("name") or "").lower())
    return {
        "ok": True,
        "count": len(rows),
        "services": rows,
        "api_self_services": sorted(_API_SELF_SERVICES),
        "critical_requires_confirm": True,
    }


def start_windows_service(name: str) -> dict[str, Any]:
    _require_windows()
    svc = normalize_service_name(name)
    _sc_control("start", svc)
    info = _query_one_service(svc)
    logger.info("host service start name=%s state=%s", svc, (info or {}).get("status"))
    return {"ok": True, "action": "start", "service": info or {"name": svc}}


def stop_windows_service(
    name: str,
    *,
    confirm_critical: bool = False,
) -> dict[str, Any]:
    _require_windows()
    svc = normalize_service_name(name)
    _guard_service_mutation(svc, action="stop", confirm_critical=confirm_critical)
    if is_api_self_service(svc):
        raise HostAdminError(
            "ExfinApi durdurma HTTP yanıtından sonra zamanlanmalıdır.",
            status_code=409,
        )
    _sc_control("stop", svc)
    info = _query_one_service(svc)
    logger.warning("host service stop name=%s state=%s", svc, (info or {}).get("status"))
    return {"ok": True, "action": "stop", "service": info or {"name": svc}}


def restart_windows_service(
    name: str,
    *,
    confirm_critical: bool = False,
) -> dict[str, Any]:
    _require_windows()
    svc = normalize_service_name(name)
    _guard_service_mutation(svc, action="restart", confirm_critical=confirm_critical)
    if is_api_self_service(svc):
        raise HostAdminError(
            "ExfinApi yeniden başlatma HTTP yanıtından sonra zamanlanmalıdır.",
            status_code=409,
        )
    _restart_service_now(svc)
    info = _query_one_service(svc)
    logger.warning("host service restart name=%s state=%s", svc, (info or {}).get("status"))
    return {"ok": True, "action": "restart", "service": info or {"name": svc}}


def schedule_api_self_service_action(
    name: str,
    action: str,
    *,
    delay_sec: int = 3,
) -> dict[str, Any]:
    """ExfinApi stop/restart: yanıt döndükten sonra arka planda çalışır."""
    _require_windows()
    svc = normalize_service_name(name)
    if not is_api_self_service(svc):
        raise HostAdminError("Gecikmeli işlem yalnızca API servisi içindir.")
    act = (action or "").strip().lower()
    if act not in ("stop", "restart"):
        raise HostAdminError("Gecikmeli işlem stop veya restart olmalı.")
    delay = max(2, min(30, int(delay_sec or 3)))

    def _run_later() -> None:
        time.sleep(delay)
        try:
            if act == "stop":
                _sc_control("stop", svc)
            else:
                _restart_service_now(svc)
            logger.warning("host delayed %s name=%s done", act, svc)
        except Exception as e:  # noqa: BLE001
            logger.error("host delayed %s name=%s failed: %s", act, svc, e)

    threading.Thread(target=_run_later, name=f"host-{act}-{svc}", daemon=True).start()
    logger.warning("host scheduled %s name=%s delay_sec=%s", act, svc, delay)
    return {
        "ok": True,
        "action": act,
        "scheduled": True,
        "delay_sec": delay,
        "service": {"name": svc},
        "message": (
            f"{svc} {delay} saniye sonra {('durdurulacak' if act == 'stop' else 'yeniden başlatılacak')}. "
            "HTTP yanıtı tamamlandıktan sonra uygulanır."
        ),
    }


def _guard_service_mutation(name: str, *, action: str, confirm_critical: bool) -> None:
    if is_critical_os_service(name) and not confirm_critical:
        raise HostAdminError(
            f"Kritik OS servisi '{name}' için {action} confirm_critical=true ister.",
            status_code=400,
        )


# ---------------------------------------------------------------------------
# Internals
# ---------------------------------------------------------------------------


def _validate_session_id(session_id: int, *, action: str) -> int:
    try:
        sid = int(session_id)
    except (TypeError, ValueError) as e:
        raise HostAdminError("Geçersiz oturum kimliği.") from e
    if sid < 0:
        raise HostAdminError("Geçersiz oturum kimliği.")
    if sid == 0:
        raise HostAdminError(
            f"Oturum 0 (servisler / SYSTEM) {action} edilemez; API servisi düşmesin.",
            status_code=403,
        )
    if sid >= 65536:
        raise HostAdminError("Dinleme (Listen) oturumu hedeflenemez.", status_code=403)
    return sid


def _session_or_raise(session_id: int) -> dict[str, Any]:
    listed = list_sessions().get("sessions") or []
    for row in listed:
        if int(row.get("session_id") or -1) == session_id:
            state = str(row.get("state") or "")
            if state == "Listen":
                raise HostAdminError("Dinleme (Listen) oturumu hedeflenemez.", status_code=403)
            return row
    raise HostAdminError(f"Oturum bulunamadı: {session_id}", status_code=404)


def _run(args: list[str], timeout: float = 20) -> subprocess.CompletedProcess[str]:
    kwargs: dict[str, Any] = {
        "capture_output": True,
        "text": True,
        "timeout": timeout,
        "encoding": "utf-8",
        "errors": "replace",
    }
    if _IS_WINDOWS:
        kwargs["creationflags"] = _CREATE_NO_WINDOW
    return subprocess.run(args, **kwargs)


def _wts_list_sessions() -> Optional[list[dict[str, Any]]]:
    try:
        import ctypes
        from ctypes import wintypes
    except Exception:
        return None
    try:
        wtsapi = ctypes.WinDLL("wtsapi32", use_last_error=True)
    except Exception as e:
        logger.debug("wtsapi32 load failed: %s", e)
        return None

    class WTS_SESSION_INFOW(ctypes.Structure):
        _fields_ = [
            ("SessionId", wintypes.DWORD),
            ("pWinStationName", wintypes.LPWSTR),
            ("State", wintypes.DWORD),
        ]

    pp = ctypes.POINTER(WTS_SESSION_INFOW)()
    count = wintypes.DWORD(0)
    wtsapi.WTSEnumerateSessionsW.argtypes = [
        wintypes.HANDLE,
        wintypes.DWORD,
        wintypes.DWORD,
        ctypes.POINTER(ctypes.POINTER(WTS_SESSION_INFOW)),
        ctypes.POINTER(wintypes.DWORD),
    ]
    wtsapi.WTSEnumerateSessionsW.restype = wintypes.BOOL
    ok = wtsapi.WTSEnumerateSessionsW(None, 0, 1, ctypes.byref(pp), ctypes.byref(count))
    if not ok:
        logger.debug("WTSEnumerateSessionsW failed err=%s", ctypes.GetLastError())
        return None

    rows: list[dict[str, Any]] = []
    try:
        for i in range(int(count.value)):
            info = pp[i]
            sid = int(info.SessionId)
            station = info.pWinStationName or ""
            state_n = int(info.State)
            user = _wts_query_str(wtsapi, sid, _WTS_USER_NAME)
            domain = _wts_query_str(wtsapi, sid, _WTS_DOMAIN_NAME)
            winsta = _wts_query_str(wtsapi, sid, _WTS_WINSTATION_NAME) or station
            display_user = user
            if user and domain:
                display_user = f"{domain}\\{user}"
            protected = sid == 0 or state_n == 6
            rows.append(
                {
                    "session_id": sid,
                    "username": user,
                    "domain": domain,
                    "account": display_user,
                    "session_name": winsta,
                    "state": _WTS_STATES.get(state_n, str(state_n)),
                    "state_code": state_n,
                    "protected": protected,
                    "can_disconnect": (not protected) and state_n in (0, 1, 2, 3, 5),
                    "can_logoff": (not protected) and bool(user),
                }
            )
    finally:
        try:
            wtsapi.WTSFreeMemory(pp)
        except Exception:
            pass
    rows.sort(key=lambda r: int(r.get("session_id") or 0))
    return rows


def _wts_query_str(wtsapi: Any, session_id: int, info_class: int) -> str:
    import ctypes
    from ctypes import wintypes

    buf = ctypes.c_void_p()
    nbytes = wintypes.DWORD(0)
    wtsapi.WTSQuerySessionInformationW.argtypes = [
        wintypes.HANDLE,
        wintypes.DWORD,
        wintypes.DWORD,
        ctypes.POINTER(ctypes.c_void_p),
        ctypes.POINTER(wintypes.DWORD),
    ]
    wtsapi.WTSQuerySessionInformationW.restype = wintypes.BOOL
    ok = wtsapi.WTSQuerySessionInformationW(
        None, int(session_id), int(info_class), ctypes.byref(buf), ctypes.byref(nbytes)
    )
    if not ok or not buf.value:
        return ""
    try:
        return ctypes.wstring_at(buf.value) or ""
    except Exception:
        return ""
    finally:
        try:
            wtsapi.WTSFreeMemory(buf)
        except Exception:
            pass


def _wts_disconnect(session_id: int) -> None:
    import ctypes
    from ctypes import wintypes

    wtsapi = ctypes.WinDLL("wtsapi32", use_last_error=True)
    wtsapi.WTSDisconnectSession.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.BOOL]
    wtsapi.WTSDisconnectSession.restype = wintypes.BOOL
    if not wtsapi.WTSDisconnectSession(None, int(session_id), True):
        raise _win_err("Oturum kesilemedi", ctypes.GetLastError())


def _wts_logoff(session_id: int) -> None:
    import ctypes
    from ctypes import wintypes

    wtsapi = ctypes.WinDLL("wtsapi32", use_last_error=True)
    wtsapi.WTSLogoffSession.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.BOOL]
    wtsapi.WTSLogoffSession.restype = wintypes.BOOL
    if not wtsapi.WTSLogoffSession(None, int(session_id), True):
        raise _win_err("Oturum kapatılamadı", ctypes.GetLastError())


def _query_user_sessions() -> list[dict[str, Any]]:
    """Yedek: `query user` / `qwinsta` (dil bağımsız değil; WTS başarısızsa)."""
    rows: list[dict[str, Any]] = []
    try:
        completed = _run(["query", "user"], timeout=10)
        text = completed.stdout or ""
    except Exception as e:
        logger.debug("query user failed: %s", e)
        text = ""
    for line in text.splitlines()[1:]:
        raw = line.rstrip()
        if not raw.strip():
            continue
        if raw.startswith(">"):
            raw = " " + raw[1:]
        parts = raw.split()
        if len(parts) < 3:
            continue
        # USERNAME [SESSIONNAME] ID STATE
        sid = None
        state = ""
        username = parts[0]
        session_name = ""
        for i, tok in enumerate(parts):
            if tok.isdigit():
                sid = int(tok)
                state = parts[i + 1] if i + 1 < len(parts) else ""
                if i == 2:
                    session_name = parts[1]
                break
        if sid is None:
            continue
        rows.append(
            {
                "session_id": sid,
                "username": username,
                "domain": "",
                "account": username,
                "session_name": session_name,
                "state": state or "Unknown",
                "state_code": -1,
                "protected": sid == 0,
                "can_disconnect": sid != 0,
                "can_logoff": sid != 0 and bool(username),
            }
        )
    return rows


def _net_user_enum() -> list[dict[str, Any]]:
    import ctypes
    from ctypes import wintypes

    netapi = ctypes.WinDLL("netapi32", use_last_error=True)

    class USER_INFO_0(ctypes.Structure):
        _fields_ = [("usri0_name", wintypes.LPWSTR)]

    buf = ctypes.c_void_p()
    read = wintypes.DWORD(0)
    total = wintypes.DWORD(0)
    resume = wintypes.DWORD(0)
    FILTER_NORMAL_ACCOUNT = 2
    MAX_PREFERRED = 0xFFFFFFFF
    netapi.NetUserEnum.argtypes = [
        wintypes.LPCWSTR,
        wintypes.DWORD,
        wintypes.DWORD,
        ctypes.POINTER(ctypes.c_void_p),
        wintypes.DWORD,
        ctypes.POINTER(wintypes.DWORD),
        ctypes.POINTER(wintypes.DWORD),
        ctypes.POINTER(wintypes.DWORD),
    ]
    netapi.NetUserEnum.restype = wintypes.DWORD
    status_n = netapi.NetUserEnum(
        None,
        0,
        FILTER_NORMAL_ACCOUNT,
        ctypes.byref(buf),
        MAX_PREFERRED,
        ctypes.byref(read),
        ctypes.byref(total),
        ctypes.byref(resume),
    )
    if status_n != 0:
        raise _win_err("Yerel kullanıcı listesi alınamadı", int(status_n))
    users: list[dict[str, Any]] = []
    try:
        arr = ctypes.cast(buf, ctypes.POINTER(USER_INFO_0))
        for i in range(int(read.value)):
            name = arr[i].usri0_name or ""
            if not name:
                continue
            users.append(
                {
                    "username": name,
                    "blocked": is_blocked_account(name),
                }
            )
    finally:
        if buf:
            netapi.NetApiBufferFree(buf)
    users.sort(key=lambda u: str(u.get("username") or "").lower())
    return users


def _net_user_set_password(username: str, password: str) -> None:
    import ctypes
    from ctypes import wintypes

    netapi = ctypes.WinDLL("netapi32", use_last_error=True)

    class USER_INFO_1003(ctypes.Structure):
        _fields_ = [("usri1003_password", wintypes.LPWSTR)]

    info = USER_INFO_1003()
    info.usri1003_password = password
    parm_err = wintypes.DWORD(0)
    netapi.NetUserSetInfo.argtypes = [
        wintypes.LPCWSTR,
        wintypes.LPCWSTR,
        wintypes.DWORD,
        ctypes.c_void_p,
        ctypes.POINTER(wintypes.DWORD),
    ]
    netapi.NetUserSetInfo.restype = wintypes.DWORD
    status_n = netapi.NetUserSetInfo(
        None, username, 1003, ctypes.byref(info), ctypes.byref(parm_err)
    )
    # Parolayı yapıdan düşür
    info.usri1003_password = None
    if status_n != 0:
        # 2221 = kullanıcı yok, 2245 = parola politikası
        code = int(status_n)
        if code == 2221:
            raise HostAdminError(f"Yerel kullanıcı bulunamadı: {username}", status_code=404)
        if code == 2245:
            raise HostAdminError("Şifre Windows parola politikasına uymuyor.", status_code=400)
        raise _win_err("Şifre değiştirilemedi", code)


def _uninstall_registry_programs() -> list[dict[str, Any]]:
    import winreg

    roots = [
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall", "64"),
        (
            winreg.HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
            "32",
        ),
        (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall", "user"),
    ]
    seen: set[tuple[str, str, str]] = set()
    out: list[dict[str, Any]] = []
    for hive, path, arch in roots:
        try:
            key = winreg.OpenKey(hive, path)
        except OSError:
            continue
        try:
            i = 0
            while True:
                try:
                    sub = winreg.EnumKey(key, i)
                except OSError:
                    break
                i += 1
                try:
                    sk = winreg.OpenKey(key, sub)
                except OSError:
                    continue
                try:
                    name = _reg_str(sk, "DisplayName")
                    if not name:
                        continue
                    version = _reg_str(sk, "DisplayVersion")
                    publisher = _reg_str(sk, "Publisher")
                    install_date = _reg_str(sk, "InstallDate")
                    system_component = _reg_dword(sk, "SystemComponent")
                    release_type = _reg_str(sk, "ReleaseType")
                    ident = (name.lower(), version.lower(), publisher.lower())
                    if ident in seen:
                        continue
                    seen.add(ident)
                    out.append(
                        {
                            "name": name,
                            "version": version,
                            "publisher": publisher,
                            "install_date": install_date,
                            "arch": arch,
                            "system_component": bool(system_component),
                            "release_type": release_type,
                        }
                    )
                finally:
                    winreg.CloseKey(sk)
        finally:
            winreg.CloseKey(key)
    return out


def _reg_str(key: Any, name: str) -> str:
    import winreg

    try:
        val, _typ = winreg.QueryValueEx(key, name)
    except OSError:
        return ""
    if val is None:
        return ""
    return str(val).strip()


def _reg_dword(key: Any, name: str) -> int:
    import winreg

    try:
        val, _typ = winreg.QueryValueEx(key, name)
        return int(val or 0)
    except Exception:
        return 0


def _filetime_int(ft: Any) -> int:
    return (int(ft.dwHighDateTime) << 32) | int(ft.dwLowDateTime)


def _cpu_percent(*, sample_sec: float = 0.18) -> Optional[float]:
    import ctypes
    from ctypes import wintypes

    class FILETIME(ctypes.Structure):
        _fields_ = [("dwLowDateTime", wintypes.DWORD), ("dwHighDateTime", wintypes.DWORD)]

    idle1, kernel1, user1 = FILETIME(), FILETIME(), FILETIME()
    idle2, kernel2, user2 = FILETIME(), FILETIME(), FILETIME()
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    if not kernel32.GetSystemTimes(ctypes.byref(idle1), ctypes.byref(kernel1), ctypes.byref(user1)):
        return None
    time.sleep(max(0.05, float(sample_sec)))
    if not kernel32.GetSystemTimes(ctypes.byref(idle2), ctypes.byref(kernel2), ctypes.byref(user2)):
        return None
    idle = _filetime_int(idle2) - _filetime_int(idle1)
    kernel = _filetime_int(kernel2) - _filetime_int(kernel1)
    user = _filetime_int(user2) - _filetime_int(user1)
    total = kernel + user
    if total <= 0:
        return 0.0
    busy = total - idle
    pct = max(0.0, min(100.0, (busy / total) * 100.0))
    return round(pct, 1)


def _memory_status() -> dict[str, Any]:
    import ctypes
    from ctypes import wintypes

    class MEMORYSTATUSEX(ctypes.Structure):
        _fields_ = [
            ("dwLength", wintypes.DWORD),
            ("dwMemoryLoad", wintypes.DWORD),
            ("ullTotalPhys", ctypes.c_uint64),
            ("ullAvailPhys", ctypes.c_uint64),
            ("ullTotalPageFile", ctypes.c_uint64),
            ("ullAvailPageFile", ctypes.c_uint64),
            ("ullTotalVirtual", ctypes.c_uint64),
            ("ullAvailVirtual", ctypes.c_uint64),
            ("ullAvailExtendedVirtual", ctypes.c_uint64),
        ]

    stat = MEMORYSTATUSEX()
    stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    if not kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
        raise _win_err("Bellek bilgisi alınamadı")
    total = int(stat.ullTotalPhys)
    avail = int(stat.ullAvailPhys)
    used = max(0, total - avail)
    return {
        "total_bytes": total,
        "available_bytes": avail,
        "used_bytes": used,
        "percent": int(stat.dwMemoryLoad),
        "total_pagefile_bytes": int(stat.ullTotalPageFile),
        "avail_pagefile_bytes": int(stat.ullAvailPageFile),
    }


def _disk_status() -> list[dict[str, Any]]:
    import ctypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    buf = ctypes.create_unicode_buffer(512)
    n = kernel32.GetLogicalDriveStringsW(511, buf)
    drives: list[str] = []
    if n:
        drives = [d for d in buf[:n].split("\x00") if d]
    if not drives:
        drives = ["C:\\"]
    DRIVE_FIXED = 3
    DRIVE_REMOVABLE = 2
    out: list[dict[str, Any]] = []
    for drive in drives:
        dtype = int(kernel32.GetDriveTypeW(drive))
        if dtype not in (DRIVE_FIXED, DRIVE_REMOVABLE):
            continue
        try:
            usage = shutil.disk_usage(drive)
        except Exception:
            free_b = ctypes.c_uint64(0)
            total_b = ctypes.c_uint64(0)
            total_free = ctypes.c_uint64(0)
            ok = kernel32.GetDiskFreeSpaceExW(
                drive,
                ctypes.byref(free_b),
                ctypes.byref(total_b),
                ctypes.byref(total_free),
            )
            if not ok:
                continue
            total = int(total_b.value)
            free = int(total_free.value)
            used = max(0, total - free)
        else:
            total = int(usage.total)
            used = int(usage.used)
            free = int(usage.free)
        pct = round((used / total) * 100.0, 1) if total else 0.0
        out.append(
            {
                "drive": drive,
                "type": "fixed" if dtype == DRIVE_FIXED else "removable",
                "total_bytes": total,
                "used_bytes": used,
                "free_bytes": free,
                "percent": pct,
            }
        )
    return out


def _uptime_sec() -> int:
    import ctypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.GetTickCount64.restype = ctypes.c_uint64
    ms = int(kernel32.GetTickCount64())
    return max(0, ms // 1000)


def _top_processes(limit: int) -> list[dict[str, Any]]:
    import ctypes
    from ctypes import wintypes

    TH32CS_SNAPPROCESS = 0x00000002
    INVALID = ctypes.c_void_p(-1).value

    class PROCESSENTRY32W(ctypes.Structure):
        _fields_ = [
            ("dwSize", wintypes.DWORD),
            ("cntUsage", wintypes.DWORD),
            ("th32ProcessID", wintypes.DWORD),
            ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
            ("th32ModuleID", wintypes.DWORD),
            ("cntThreads", wintypes.DWORD),
            ("th32ParentProcessID", wintypes.DWORD),
            ("pcPriClassBase", ctypes.c_long),
            ("dwFlags", wintypes.DWORD),
            ("szExeFile", wintypes.WCHAR * 260),
        ]

    class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
        _fields_ = [
            ("cb", wintypes.DWORD),
            ("PageFaultCount", wintypes.DWORD),
            ("PeakWorkingSetSize", ctypes.c_size_t),
            ("WorkingSetSize", ctypes.c_size_t),
            ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPagedPoolUsage", ctypes.c_size_t),
            ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
            ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
            ("PagefileUsage", ctypes.c_size_t),
            ("PeakPagefileUsage", ctypes.c_size_t),
        ]

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    psapi = ctypes.WinDLL("psapi", use_last_error=True)
    snap = kernel32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
    if snap == INVALID or snap is None:
        return []
    rows: list[dict[str, Any]] = []
    try:
        entry = PROCESSENTRY32W()
        entry.dwSize = ctypes.sizeof(PROCESSENTRY32W)
        if not kernel32.Process32FirstW(snap, ctypes.byref(entry)):
            return []
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        PROCESS_VM_READ = 0x0010
        while True:
            pid = int(entry.th32ProcessID)
            name = entry.szExeFile or ""
            rss = 0
            if pid > 0:
                handle = kernel32.OpenProcess(
                    PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, False, pid
                )
                if handle:
                    try:
                        counters = PROCESS_MEMORY_COUNTERS()
                        counters.cb = ctypes.sizeof(PROCESS_MEMORY_COUNTERS)
                        if psapi.GetProcessMemoryInfo(
                            handle, ctypes.byref(counters), counters.cb
                        ):
                            rss = int(counters.WorkingSetSize)
                    finally:
                        kernel32.CloseHandle(handle)
            rows.append(
                {
                    "pid": pid,
                    "name": name,
                    "rss_bytes": rss,
                    "threads": int(entry.cntThreads),
                }
            )
            if not kernel32.Process32NextW(snap, ctypes.byref(entry)):
                break
    finally:
        kernel32.CloseHandle(snap)
    rows.sort(key=lambda r: int(r.get("rss_bytes") or 0), reverse=True)
    return rows[: max(0, int(limit))]


def _service_row(
    name: str,
    display: str,
    state_code: int,
    start_type: Optional[int] = None,
    pid: int = 0,
) -> dict[str, Any]:
    key = service_key(name)
    return {
        "name": name,
        "display_name": display or name,
        "status": _SERVICE_STATES.get(int(state_code), str(state_code)),
        "state_code": int(state_code),
        "start_type": _START_TYPES.get(int(start_type), "") if start_type is not None else "",
        "start_type_code": start_type,
        "pid": int(pid or 0),
        "api_self": key in _API_SELF_SERVICES,
        "app_service": key in _APP_SERVICES,
        "critical": is_critical_os_service(name),
        "can_start": int(state_code) in (1, 7),
        "can_stop": int(state_code) in (4, 7),
        "can_restart": True,
    }


def _enum_services() -> Optional[list[dict[str, Any]]]:
    try:
        import ctypes
        from ctypes import wintypes
    except Exception:
        return None
    try:
        advapi = ctypes.WinDLL("advapi32", use_last_error=True)
    except Exception as e:
        logger.debug("advapi32 load failed: %s", e)
        return None

    SC_MANAGER_CONNECT = 0x0001
    SC_MANAGER_ENUMERATE_SERVICE = 0x0004
    SC_ENUM_PROCESS_INFO = 0
    SERVICE_WIN32 = 0x00000030
    SERVICE_STATE_ALL = 0x00000003
    SERVICE_QUERY_CONFIG = 0x0001

    class SERVICE_STATUS_PROCESS(ctypes.Structure):
        _fields_ = [
            ("dwServiceType", wintypes.DWORD),
            ("dwCurrentState", wintypes.DWORD),
            ("dwControlsAccepted", wintypes.DWORD),
            ("dwWin32ExitCode", wintypes.DWORD),
            ("dwServiceSpecificExitCode", wintypes.DWORD),
            ("dwCheckPoint", wintypes.DWORD),
            ("dwWaitHint", wintypes.DWORD),
            ("dwProcessId", wintypes.DWORD),
            ("dwServiceFlags", wintypes.DWORD),
        ]

    class ENUM_SERVICE_STATUS_PROCESSW(ctypes.Structure):
        _fields_ = [
            ("lpServiceName", wintypes.LPWSTR),
            ("lpDisplayName", wintypes.LPWSTR),
            ("ServiceStatusProcess", SERVICE_STATUS_PROCESS),
        ]

    advapi.OpenSCManagerW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD]
    advapi.OpenSCManagerW.restype = wintypes.HANDLE
    scm = advapi.OpenSCManagerW(None, None, SC_MANAGER_CONNECT | SC_MANAGER_ENUMERATE_SERVICE)
    if not scm:
        logger.debug("OpenSCManagerW failed err=%s", ctypes.GetLastError())
        return None

    rows: list[dict[str, Any]] = []
    try:
        needed = wintypes.DWORD(0)
        returned = wintypes.DWORD(0)
        resume = wintypes.DWORD(0)
        advapi.EnumServicesStatusExW.restype = wintypes.BOOL
        advapi.EnumServicesStatusExW(
            scm,
            SC_ENUM_PROCESS_INFO,
            SERVICE_WIN32,
            SERVICE_STATE_ALL,
            None,
            0,
            ctypes.byref(needed),
            ctypes.byref(returned),
            ctypes.byref(resume),
            None,
        )
        buf_size = max(int(needed.value), 64 * 1024)
        buf = ctypes.create_string_buffer(buf_size)
        resume = wintypes.DWORD(0)
        ok = advapi.EnumServicesStatusExW(
            scm,
            SC_ENUM_PROCESS_INFO,
            SERVICE_WIN32,
            SERVICE_STATE_ALL,
            buf,
            buf_size,
            ctypes.byref(needed),
            ctypes.byref(returned),
            ctypes.byref(resume),
            None,
        )
        if not ok and int(needed.value) > buf_size:
            buf_size = int(needed.value) + 4096
            buf = ctypes.create_string_buffer(buf_size)
            resume = wintypes.DWORD(0)
            ok = advapi.EnumServicesStatusExW(
                scm,
                SC_ENUM_PROCESS_INFO,
                SERVICE_WIN32,
                SERVICE_STATE_ALL,
                buf,
                buf_size,
                ctypes.byref(needed),
                ctypes.byref(returned),
                ctypes.byref(resume),
                None,
            )
        if not ok:
            logger.debug("EnumServicesStatusExW failed err=%s", ctypes.GetLastError())
            return None
        arr = ctypes.cast(buf, ctypes.POINTER(ENUM_SERVICE_STATUS_PROCESSW))
        for i in range(int(returned.value)):
            item = arr[i]
            name = item.lpServiceName or ""
            display = item.lpDisplayName or name
            state = int(item.ServiceStatusProcess.dwCurrentState)
            pid = int(item.ServiceStatusProcess.dwProcessId)
            start_type = _query_start_type(advapi, scm, name, SERVICE_QUERY_CONFIG)
            if name:
                rows.append(_service_row(name, display, state, start_type, pid))
    finally:
        advapi.CloseServiceHandle(scm)
    return rows


def _query_start_type(advapi: Any, scm: Any, name: str, access: int) -> Optional[int]:
    import ctypes
    from ctypes import wintypes

    class QUERY_SERVICE_CONFIGW(ctypes.Structure):
        _fields_ = [
            ("dwServiceType", wintypes.DWORD),
            ("dwStartType", wintypes.DWORD),
            ("dwErrorControl", wintypes.DWORD),
            ("lpBinaryPathName", wintypes.LPWSTR),
            ("lpLoadOrderGroup", wintypes.LPWSTR),
            ("dwTagId", wintypes.DWORD),
            ("lpDependencies", wintypes.LPWSTR),
            ("lpServiceStartName", wintypes.LPWSTR),
            ("lpDisplayName", wintypes.LPWSTR),
        ]

    advapi.OpenServiceW.argtypes = [wintypes.HANDLE, wintypes.LPCWSTR, wintypes.DWORD]
    advapi.OpenServiceW.restype = wintypes.HANDLE
    handle = advapi.OpenServiceW(scm, name, access)
    if not handle:
        return None
    try:
        needed = wintypes.DWORD(0)
        advapi.QueryServiceConfigW(handle, None, 0, ctypes.byref(needed))
        size = max(int(needed.value), ctypes.sizeof(QUERY_SERVICE_CONFIGW) + 2048)
        buf = ctypes.create_string_buffer(size)
        if not advapi.QueryServiceConfigW(handle, buf, size, ctypes.byref(needed)):
            return None
        cfg = ctypes.cast(buf, ctypes.POINTER(QUERY_SERVICE_CONFIGW)).contents
        return int(cfg.dwStartType)
    except Exception:
        return None
    finally:
        advapi.CloseServiceHandle(handle)


def _query_one_service(name: str) -> Optional[dict[str, Any]]:
    listed = []
    try:
        listed = list_windows_services().get("services") or []
    except HostAdminError:
        return None
    key = service_key(name)
    for row in listed:
        if service_key(str(row.get("name") or "")) == key:
            return row
    return {"name": name}


def _sc_query_services() -> list[dict[str, Any]]:
    """Yedek: sc query + sc qc (yavaş; EnumServices başarısızsa)."""
    try:
        completed = _run(["sc", "query", "type=", "service", "state=", "all"], timeout=30)
        text = completed.stdout or ""
    except Exception as e:
        logger.debug("sc query failed: %s", e)
        return []
    rows: list[dict[str, Any]] = []
    current: dict[str, Any] = {}
    for line in text.splitlines():
        raw = line.strip()
        if raw.upper().startswith("SERVICE_NAME:"):
            if current.get("name"):
                rows.append(current)
            name = raw.split(":", 1)[1].strip()
            current = _service_row(name, name, 0, None, 0)
        elif raw.upper().startswith("DISPLAY_NAME:") and current:
            current["display_name"] = raw.split(":", 1)[1].strip()
        elif raw.upper().startswith("STATE") and current:
            # STATE : 4  RUNNING
            parts = raw.split()
            code = 0
            label = ""
            for tok in parts:
                if tok.isdigit():
                    code = int(tok)
                elif tok.isalpha() and tok.upper() not in ("STATE",):
                    label = tok
            rebuilt = _service_row(
                str(current.get("name") or ""),
                str(current.get("display_name") or ""),
                code,
                None,
                0,
            )
            if label:
                rebuilt["status"] = label
            current = rebuilt
    if current.get("name"):
        rows.append(current)
    for row in rows:
        st = _sc_start_type(str(row.get("name") or ""))
        if st is not None:
            row["start_type_code"] = st
            row["start_type"] = _START_TYPES.get(st, "")
    return rows


def _sc_start_type(name: str) -> Optional[int]:
    try:
        completed = _run(["sc", "qc", name], timeout=8)
        text = completed.stdout or ""
    except Exception:
        return None
    for line in text.splitlines():
        if "START_TYPE" in line.upper() or "BASLATMA" in line.upper():
            for tok in line.split():
                if tok.isdigit():
                    return int(tok)
    return None


def _sc_control(action: str, name: str) -> None:
    act = (action or "").strip().lower()
    if act not in ("start", "stop"):
        raise HostAdminError("Servis komutu start veya stop olmalı.")
    try:
        completed = _run(["sc", act, name], timeout=45)
    except subprocess.TimeoutExpired as e:
        raise HostAdminError(f"Servis {act} zaman aşımı: {name}", status_code=504) from e
    out = ((completed.stdout or "") + "\n" + (completed.stderr or "")).strip()
    # 1056 already running, 1062 not started — start/stop idempotent kabul
    if completed.returncode != 0:
        low = out.lower()
        if act == "start" and ("1056" in out or "already" in low or "zaten" in low):
            return
        if act == "stop" and ("1062" in out or "not been started" in low or "başlatılmamış" in low):
            return
        raise HostAdminError(
            f"Servis {act} başarısız ({name}): {out[:240] or completed.returncode}",
            status_code=500,
        )
    _wait_service_state(name, want_running=(act == "start"), timeout_sec=40)


def _restart_service_now(name: str) -> None:
    info = _query_one_service(name) or {}
    state = str(info.get("status") or "")
    if state not in ("Stopped", "StopPending"):
        _sc_control("stop", name)
    _sc_control("start", name)


def _wait_service_state(name: str, *, want_running: bool, timeout_sec: float) -> None:
    deadline = time.time() + max(5.0, float(timeout_sec))
    target = "Running" if want_running else "Stopped"
    while time.time() < deadline:
        info = None
        try:
            rows = _enum_services() or []
            key = service_key(name)
            for row in rows:
                if service_key(str(row.get("name") or "")) == key:
                    info = row
                    break
        except Exception:
            info = None
        if info and str(info.get("status") or "") == target:
            return
        time.sleep(0.4)
    # Zaman aşımı öldürücü değil; sc başarılıysa devam
    logger.debug("service %s wait %s timeout", name, target)
