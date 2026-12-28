"""Cloudflare Tunnel (opt-in): local API port → public HTTPS URL.

Prefer named / existing PUBLIC_API_URL (*.lanly.app). Named mode runs
cloudflared on this API host with data/cloudflared.token (no static IP).
Else quick tunnel:
  cloudflared tunnel --url http://127.0.0.1:{port}
→ https://*.trycloudflare.com

State: data/cloudflare_tunnel.json (+ optional .env PUBLIC_API_URL).
"""

from __future__ import annotations

import json
import logging
import os
import re
import shutil
import signal
import subprocess
import sys
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

from app.config import resolve_base_dir

logger = logging.getLogger(__name__)

_TRY_CF_RE = re.compile(
    r"https://[a-z0-9-]+\.trycloudflare\.com",
    re.IGNORECASE,
)
_STATE_NAME = "cloudflare_tunnel.json"
_PID_NAME = "cloudflare_tunnel.pid"
_TOKEN_NAME = "cloudflared.token"
_NSSM_SERVICE = "ExfinCloudflared"


@dataclass
class TunnelStatus:
    enabled: bool = False
    running: bool = False
    mode: str = ""  # named | quick | none
    public_url: str = ""
    local_url: str = ""
    pid: Optional[int] = None
    error: str = ""
    cloudflared: str = ""

    def as_dict(self) -> dict[str, Any]:
        return {
            "enabled": self.enabled,
            "running": self.running,
            "mode": self.mode or "none",
            "public_url": self.public_url or "",
            "local_url": self.local_url or "",
            "pid": self.pid,
            "error": self.error or "",
            "cloudflared": self.cloudflared or "",
        }


class CloudflareTunnelManager:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._proc: Optional[subprocess.Popen] = None
        self._public_url = ""
        self._mode = ""
        self._error = ""
        self._local_url = ""

    def _base(self) -> Path:
        return resolve_base_dir()

    def _data_dir(self) -> Path:
        d = self._base() / "data"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def _state_path(self) -> Path:
        return self._data_dir() / _STATE_NAME

    def _pid_path(self) -> Path:
        return self._data_dir() / _PID_NAME

    def _token_path(self) -> Path:
        return self._data_dir() / _TOKEN_NAME

    def has_named_token(self) -> bool:
        return bool(self._read_token())

    def _read_token(self) -> str:
        path = self._token_path()
        if path.is_file():
            try:
                return path.read_text(encoding="utf-8").strip()
            except Exception:
                return ""
        return (os.environ.get("CLOUDFLARE_TUNNEL_TOKEN") or "").strip()

    def _nssm_running(self) -> bool:
        if sys.platform != "win32":
            return False
        try:
            out = subprocess.run(
                ["sc", "query", _NSSM_SERVICE],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                check=False,
            )
            return "RUNNING" in (out.stdout or "")
        except Exception:
            return False

    def find_cloudflared(self) -> str:
        env = (os.environ.get("CLOUDFLARED_PATH") or "").strip()
        if env and Path(env).is_file():
            return env
        which = shutil.which("cloudflared")
        if which:
            return which
        # Common Windows install locations
        candidates = [
            self._base() / "cloudflared.exe",
            self._base() / "bin" / "cloudflared.exe",
            Path(os.environ.get("ProgramFiles", r"C:\Program Files"))
            / "cloudflared"
            / "cloudflared.exe",
            Path(os.environ.get("LOCALAPPDATA", ""))
            / "cloudflared"
            / "cloudflared.exe",
        ]
        for p in candidates:
            if p and Path(p).is_file():
                return str(p)
        return ""

    def ensure_cloudflared(self) -> str:
        existing = self.find_cloudflared()
        if existing:
            return existing
        if sys.platform != "win32":
            return ""
        dest = self._base() / "cloudflared.exe"
        try:
            import urllib.request

            url = (
                "https://github.com/cloudflare/cloudflared/releases/latest/"
                "download/cloudflared-windows-amd64.exe"
            )
            urllib.request.urlretrieve(url, dest)
            if dest.is_file() and dest.stat().st_size > 1_000_000:
                return str(dest)
        except Exception as e:  # noqa: BLE001
            logger.warning("cloudflared download failed: %s", e)
        return self.find_cloudflared()

    def _read_state(self) -> dict[str, Any]:
        path = self._state_path()
        if not path.is_file():
            return {}
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def _write_state(self, data: dict[str, Any]) -> None:
        path = self._state_path()
        path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    def _pid_alive(self, pid: int) -> bool:
        if pid <= 0:
            return False
        try:
            if sys.platform == "win32":
                import ctypes

                kernel32 = ctypes.windll.kernel32  # type: ignore[attr-defined]
                SYNCHRONIZE = 0x00100000
                handle = kernel32.OpenProcess(SYNCHRONIZE, False, pid)
                if handle:
                    kernel32.CloseHandle(handle)
                    return True
                return False
            os.kill(pid, 0)
            return True
        except OSError:
            return False

    def status(self, *, api_port: int = 8000, public_api_url: str = "") -> TunnelStatus:
        cf = self.find_cloudflared()
        state = self._read_state()
        local = f"http://127.0.0.1:{int(api_port or 8000)}"
        named = (public_api_url or state.get("named_url") or "").strip().rstrip("/")
        quick = (self._public_url or state.get("public_url") or "").strip().rstrip("/")

        pid = self._proc.pid if self._proc and self._proc.poll() is None else None
        if pid is None:
            try:
                raw = self._pid_path().read_text(encoding="utf-8").strip()
                cand = int(raw)
                if self._pid_alive(cand):
                    pid = cand
            except Exception:
                pid = None

        mode = ""
        public = ""
        if named and (".lanly.app" in named.lower()):
            mode = "named"
            public = named
        elif quick:
            mode = "quick"
            public = quick
        elif state.get("mode"):
            mode = str(state.get("mode") or "")
            public = str(state.get("public_url") or named or "")

        named_alive = bool(pid) or self._nssm_running()
        enabled = bool(state.get("enabled")) or named_alive or mode == "named"
        running = named_alive if mode == "named" else bool(pid)
        return TunnelStatus(
            enabled=enabled,
            running=running,
            mode=mode or "none",
            public_url=public,
            local_url=local,
            pid=pid,
            error=self._error or str(state.get("error") or ""),
            cloudflared=cf,
        )

    def stop(self) -> TunnelStatus:
        with self._lock:
            self._error = ""
            proc = self._proc
            self._proc = None
            if proc and proc.poll() is None:
                try:
                    if sys.platform == "win32":
                        proc.terminate()
                        try:
                            proc.wait(timeout=5)
                        except subprocess.TimeoutExpired:
                            proc.kill()
                    else:
                        proc.send_signal(signal.SIGTERM)
                        try:
                            proc.wait(timeout=5)
                        except subprocess.TimeoutExpired:
                            proc.kill()
                except Exception as e:  # noqa: BLE001
                    self._error = str(e)
                    logger.warning("cloudflared stop: %s", e)

            # Orphan pid file
            try:
                raw = self._pid_path().read_text(encoding="utf-8").strip()
                pid = int(raw)
                if self._pid_alive(pid):
                    if sys.platform == "win32":
                        subprocess.run(
                            ["taskkill", "/PID", str(pid), "/F", "/T"],
                            capture_output=True,
                            check=False,
                        )
                    else:
                        os.kill(pid, signal.SIGTERM)
            except Exception:
                pass
            try:
                self._pid_path().unlink(missing_ok=True)
            except Exception:
                pass

            if sys.platform == "win32":
                try:
                    subprocess.run(
                        ["sc", "stop", _NSSM_SERVICE],
                        capture_output=True,
                        check=False,
                    )
                except Exception:
                    pass

            prev = self._read_state()
            named = str(prev.get("named_url") or "")
            self._public_url = named if ".lanly.app" in named.lower() else ""
            self._mode = "named" if self._public_url else "none"
            self._write_state(
                {
                    "enabled": False,
                    "mode": self._mode,
                    "public_url": self._public_url,
                    "named_url": named,
                    "local_url": self._local_url or prev.get("local_url") or "",
                    "error": self._error,
                    "stopped_at": time.time(),
                }
            )
            port = 8000
            try:
                lu = str(prev.get("local_url") or "")
                if ":" in lu:
                    port = int(lu.rsplit(":", 1)[-1])
            except Exception:
                pass
            return self.status(api_port=port, public_api_url=named)

    def start(
        self,
        *,
        api_port: int = 8000,
        prefer_named: bool = True,
        named_url: str = "",
        force_quick: bool = False,
    ) -> TunnelStatus:
        with self._lock:
            self._error = ""
            local = f"http://127.0.0.1:{int(api_port or 8000)}"
            self._local_url = local
            named = (named_url or "").strip().rstrip("/")

            token = self._read_token()
            if prefer_named and not force_quick and token:
                return self._start_named(api_port=api_port, named_url=named, local=local)
            if (
                prefer_named
                and not force_quick
                and named
                and ".lanly.app" in named.lower()
            ):
                self._mode = "named"
                self._public_url = named
                self._write_state(
                    {
                        "enabled": True,
                        "mode": "named",
                        "public_url": named,
                        "named_url": named,
                        "local_url": local,
                        "error": "",
                        "started_at": time.time(),
                    }
                )
                return self.status(api_port=api_port, public_api_url=named)

            # Stop previous quick tunnel before starting a new one
            if self._proc and self._proc.poll() is None:
                try:
                    self._proc.terminate()
                    self._proc.wait(timeout=3)
                except Exception:
                    try:
                        self._proc.kill()
                    except Exception:
                        pass
                self._proc = None

            cf = self.find_cloudflared()
            if not cf:
                self._error = (
                    "cloudflared bulunamadı. Windows: cloudflared.exe kurun "
                    "veya CLOUDFLARED_PATH / kurulum klasörüne koyun. "
                    "https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/"
                )
                self._write_state(
                    {
                        "enabled": True,
                        "mode": "none",
                        "public_url": "",
                        "named_url": named,
                        "local_url": local,
                        "error": self._error,
                    }
                )
                return self.status(api_port=api_port, public_api_url=named)

            creationflags = 0
            if sys.platform == "win32":
                creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) | getattr(
                    subprocess, "CREATE_NEW_PROCESS_GROUP", 0
                )

            try:
                proc = subprocess.Popen(
                    [cf, "tunnel", "--url", local, "--no-autoupdate"],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    creationflags=creationflags,
                )
            except Exception as e:  # noqa: BLE001
                self._error = f"cloudflared başlatılamadı: {e}"
                self._write_state(
                    {
                        "enabled": True,
                        "mode": "none",
                        "public_url": "",
                        "named_url": named,
                        "local_url": local,
                        "error": self._error,
                    }
                )
                return self.status(api_port=api_port, public_api_url=named)

            self._proc = proc
            try:
                self._pid_path().write_text(str(proc.pid), encoding="utf-8")
            except Exception:
                pass

            url = self._wait_for_url(proc, timeout_sec=45.0)
            if not url:
                self._error = (
                    self._error
                    or "trycloudflare.com URL alınamadı (cloudflared çıktısı / ağ)."
                )
                # leave process running in case URL appears later — still kill if dead
                if proc.poll() is not None:
                    self._proc = None
                self._write_state(
                    {
                        "enabled": True,
                        "mode": "quick" if self._public_url else "none",
                        "public_url": self._public_url,
                        "named_url": named,
                        "local_url": local,
                        "pid": proc.pid if proc.poll() is None else None,
                        "error": self._error,
                    }
                )
                return self.status(api_port=api_port, public_api_url=named)

            self._public_url = url
            self._mode = "quick"
            self._write_state(
                {
                    "enabled": True,
                    "mode": "quick",
                    "public_url": url,
                    "named_url": named,
                    "local_url": local,
                    "pid": proc.pid,
                    "error": "",
                    "started_at": time.time(),
                }
            )
            logger.info("cloudflared quick tunnel ready: %s → %s", local, url)
            return self.status(api_port=api_port, public_api_url=named)

    def _start_named(self, *, api_port: int, named_url: str, local: str) -> TunnelStatus:
        named = (named_url or "").strip().rstrip("/")
        token = self._read_token()
        if not token:
            self._error = "Tunnel token yok; named lanly.app baslatilamadi."
            self._write_state(
                {
                    "enabled": True,
                    "mode": "named",
                    "public_url": named,
                    "named_url": named,
                    "local_url": local,
                    "error": self._error,
                }
            )
            return self.status(api_port=api_port, public_api_url=named)

        if self._nssm_running():
            self._mode = "named"
            self._public_url = named
            self._error = ""
            self._write_state(
                {
                    "enabled": True,
                    "mode": "named",
                    "public_url": named,
                    "named_url": named,
                    "local_url": local,
                    "error": "",
                    "started_at": time.time(),
                }
            )
            return self.status(api_port=api_port, public_api_url=named)

        if self._proc and self._proc.poll() is None and self._mode == "named":
            return self.status(api_port=api_port, public_api_url=named)

        cf = self.ensure_cloudflared()
        if not cf:
            self._error = (
                "cloudflared bulunamadı. Windows: cloudflared.exe kurun "
                "veya CLOUDFLARED_PATH / kurulum klasörüne koyun."
            )
            self._write_state(
                {
                    "enabled": True,
                    "mode": "none",
                    "public_url": named,
                    "named_url": named,
                    "local_url": local,
                    "error": self._error,
                }
            )
            return self.status(api_port=api_port, public_api_url=named)

        try:
            self._token_path().write_text(token, encoding="utf-8")
        except Exception as e:  # noqa: BLE001
            self._error = f"tunnel token yazilamadi: {e}"
            return self.status(api_port=api_port, public_api_url=named)

        creationflags = 0
        if sys.platform == "win32":
            creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0) | getattr(
                subprocess, "CREATE_NEW_PROCESS_GROUP", 0
            )
        try:
            proc = subprocess.Popen(
                [cf, "tunnel", "--no-autoupdate", "run", "--token-file", str(self._token_path())],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                creationflags=creationflags,
            )
        except Exception as e:  # noqa: BLE001
            self._error = f"cloudflared named baslatilamadi: {e}"
            self._write_state(
                {
                    "enabled": True,
                    "mode": "named",
                    "public_url": named,
                    "named_url": named,
                    "local_url": local,
                    "error": self._error,
                }
            )
            return self.status(api_port=api_port, public_api_url=named)

        self._proc = proc
        self._mode = "named"
        self._public_url = named
        self._error = ""
        try:
            self._pid_path().write_text(str(proc.pid), encoding="utf-8")
        except Exception:
            pass
        time.sleep(1.5)
        if proc.poll() is not None:
            self._error = f"cloudflared named cikti (exit={proc.returncode})"
            self._proc = None
        self._write_state(
            {
                "enabled": True,
                "mode": "named" if not self._error else "none",
                "public_url": named,
                "named_url": named,
                "local_url": local,
                "pid": proc.pid if proc.poll() is None else None,
                "error": self._error,
                "started_at": time.time(),
            }
        )
        logger.info("cloudflared named tunnel start: %s", named or local)
        return self.status(api_port=api_port, public_api_url=named)

    def _wait_for_url(self, proc: subprocess.Popen, timeout_sec: float) -> str:
        deadline = time.time() + timeout_sec
        buf: list[str] = []

        def reader() -> None:
            try:
                assert proc.stdout is not None
                for line in proc.stdout:
                    buf.append(line)
                    m = _TRY_CF_RE.search(line)
                    if m:
                        self._public_url = m.group(0).rstrip("/")
                        return
            except Exception as e:  # noqa: BLE001
                self._error = str(e)

        t = threading.Thread(target=reader, daemon=True)
        t.start()
        while time.time() < deadline:
            if self._public_url:
                return self._public_url
            if proc.poll() is not None:
                tail = "".join(buf[-20:])
                self._error = f"cloudflared çıktı (exit={proc.returncode}): {tail[:240]}"
                return ""
            time.sleep(0.2)
        # last scan of buffer
        joined = "".join(buf)
        m = _TRY_CF_RE.search(joined)
        if m:
            self._public_url = m.group(0).rstrip("/")
            return self._public_url
        self._error = "Timeout: trycloudflare.com URL görülmedi"
        return ""


_manager: Optional[CloudflareTunnelManager] = None


def get_tunnel_manager() -> CloudflareTunnelManager:
    global _manager
    if _manager is None:
        _manager = CloudflareTunnelManager()
    return _manager
