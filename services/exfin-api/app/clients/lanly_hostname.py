"""Publish tenant hostname to LANLY and refresh Cloudflare when LAN IP changes.

Dedicated tunnel origin stays loopback. While DNS still points at the shared
tunnel, LANLY updates that ingress to the current LAN origin.
"""

from __future__ import annotations

import json
import logging
import os
import socket
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Optional

from app.config import resolve_base_dir

logger = logging.getLogger(__name__)

_DEFAULT_API = "https://api.lanly.app"
_DEFAULT_TOKEN = "exfin-insight-lanly-v1"
_STATE_NAME = "lanly_hostname.json"


def _env_map() -> dict[str, str]:
    path = resolve_base_dir() / ".env"
    out: dict[str, str] = {}
    if not path.is_file():
        return out
    try:
        for line in path.read_text(encoding="utf-8").splitlines():
            raw = line.strip()
            if not raw or raw.startswith("#") or "=" not in raw:
                continue
            key, val = raw.split("=", 1)
            out[key.strip()] = val.strip().strip('"').strip("'")
    except Exception:
        return out
    return out


def _state_path() -> Path:
    d = resolve_base_dir() / "data"
    d.mkdir(parents=True, exist_ok=True)
    return d / _STATE_NAME


def local_lan_ipv4() -> str:
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(1.5)
        sock.connect(("8.8.8.8", 80))
        ip = sock.getsockname()[0]
        sock.close()
        if ip and not ip.startswith("127."):
            return ip
    except Exception:
        pass
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127."):
                return ip
    except Exception:
        pass
    return ""


def _firm_code(env: dict[str, str]) -> str:
    raw = (
        env.get("TENANT_CODE")
        or env.get("FIRM_CODE")
        or os.environ.get("TENANT_CODE")
        or os.environ.get("FIRM_CODE")
        or ""
    )
    return "".join(ch for ch in raw.strip().lower() if ch.isalnum() or ch in "._-")


def _api_port(env: dict[str, str]) -> int:
    raw = env.get("API_PORT") or env.get("PORT") or os.environ.get("API_PORT") or "8000"
    try:
        port = int(raw)
    except Exception:
        port = 8000
    return port if 0 < port < 65536 else 8000


def publish_hostname() -> dict[str, Any]:
    env = _env_map()
    code = _firm_code(env)
    if len(code) < 2:
        return {"ok": False, "error": "code_missing"}

    port = _api_port(env)
    lan_ip = local_lan_ipv4()
    lan_origin = f"http://{lan_ip}:{port}" if lan_ip else ""
    prev: dict[str, Any] = {}
    state_file = _state_path()
    if state_file.is_file():
        try:
            loaded = json.loads(state_file.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                prev = loaded
        except Exception:
            prev = {}

    api_base = (
        os.environ.get("EXFIN_LANLY_API_URL")
        or env.get("EXFIN_LANLY_API_URL")
        or _DEFAULT_API
    ).rstrip("/")
    token = (
        os.environ.get("EXFIN_LANLY_REGISTER_TOKEN")
        or env.get("EXFIN_LANLY_REGISTER_TOKEN")
        or _DEFAULT_TOKEN
    )
    payload = {
        "code": code,
        "port": port,
        "origin": f"http://127.0.0.1:{port}",
        "lan_origin": lan_origin or None,
        "register_token": token,
        "display_name": env.get("TENANT_NAME") or env.get("FIRM_NAME") or None,
    }
    req = urllib.request.Request(
        f"{api_base}/api/exfin/hostnames",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "EXFIN-API/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as res:
            body = json.loads(res.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as e:
        detail = ""
        try:
            detail = e.read().decode("utf-8", errors="replace")[:180]
        except Exception:
            detail = str(e)
        logger.warning("lanly hostname publish HTTP %s: %s", e.code, detail)
        return {"ok": False, "error": f"http_{e.code}"}
    except Exception as e:  # noqa: BLE001
        logger.warning("lanly hostname publish failed: %s", e)
        return {"ok": False, "error": "network"}

    ok = bool(body.get("ok"))
    tunnel_token = str(body.get("tunnelToken") or "").strip()
    if tunnel_token:
        token_path = resolve_base_dir() / "data" / "cloudflared.token"
        try:
            token_path.parent.mkdir(parents=True, exist_ok=True)
            token_path.write_text(tunnel_token, encoding="utf-8")
        except Exception as e:  # noqa: BLE001
            logger.warning("cloudflared token write failed: %s", e)

    state = {
        "ok": ok,
        "code": code,
        "port": port,
        "lan_origin": lan_origin,
        "url": body.get("url") or "",
        "dnsPending": bool(body.get("dnsPending")),
        "connectorActive": bool(body.get("connectorActive")),
    }
    try:
        state_file.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    except Exception:
        pass

    if ok and prev.get("lan_origin") and prev.get("lan_origin") != lan_origin:
        logger.info("lanly Cloudflare origin guncellendi: %s → %s", prev.get("lan_origin"), lan_origin)
    elif ok:
        logger.info("lanly hostname yayinlandi: %s", body.get("url") or code)
    return {"ok": ok, **state}


def ensure_named_tunnel(api_port: Optional[int] = None) -> None:
    from app.clients.cloudflare_tunnel import get_tunnel_manager

    env = _env_map()
    named = (
        env.get("PUBLIC_API_URL")
        or env.get("EXFIN_PUBLIC_API_URL")
        or os.environ.get("PUBLIC_API_URL")
        or ""
    ).strip().rstrip("/")
    mgr = get_tunnel_manager()
    if not mgr.has_named_token():
        return
    port = int(api_port or _api_port(env))
    mgr.start(api_port=port, prefer_named=True, named_url=named)
