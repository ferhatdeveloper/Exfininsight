"""Ozel GitHub reposundan SQL sorgu havuzu (pool_*.yaml) senkronu.

Token yalnizca .env (QUERIES_GITHUB_TOKEN) — API yanitlarinda / loglarda asla acilmaz.
Private repo: GitHub Contents API + fine-grained PAT (contents:read).
"""

from __future__ import annotations

import base64
import logging
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import httpx

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)

# Yerel musteri kayitlari — GitHub'dan ezilmez
_SKIP_NAMES = frozenset(
    {
        "pool_nl_saved.yaml",
        "pool_nl_saved.yml",
        "readme.md",
        "sources.md",
        "attribution.yaml",
    }
)
_POOL_NAME_RE = re.compile(r"^pool_.*\.(yaml|yml)$", re.IGNORECASE)

_last_sync: dict[str, Any] = {
    "ok": None,
    "at": None,
    "files_written": 0,
    "files_skipped": 0,
    "error": None,
    "ref": None,
    "repo": None,
}


def _mask_token(token: str) -> str:
    t = (token or "").strip()
    if len(t) < 8:
        return "***" if t else ""
    return t[:4] + "…" + t[-2:]


def github_sync_configured(settings: Optional[Settings] = None) -> bool:
    s = settings or get_settings()
    return bool((getattr(s, "queries_github_token", "") or "").strip())


def github_sync_status(settings: Optional[Settings] = None) -> dict[str, Any]:
    """Token gostermeden durum — WinForms / API."""
    s = settings or get_settings()
    token = (getattr(s, "queries_github_token", "") or "").strip()
    owner = (getattr(s, "queries_github_owner", "") or "").strip() or "ferhatdeveloper"
    repo = (getattr(s, "queries_github_repo", "") or "").strip() or "Exfininsight"
    path = (
        getattr(s, "queries_github_path", "") or ""
    ).strip() or "services/exfin-api/config/queries"
    ref = (getattr(s, "queries_github_ref", "") or "").strip() or "main"
    return {
        "configured": bool(token),
        "token_set": bool(token),
        "token_hint": _mask_token(token) if token else None,
        "owner": owner,
        "repo": repo,
        "path": path,
        "ref": ref,
        "sync_on_start": bool(getattr(s, "queries_github_sync_on_start", False)),
        "private_ok": True,
        "api": "https://api.github.com (Contents) — raw URL kullanilmaz",
        "last": dict(_last_sync),
        "local_dir": str(getattr(s, "queries_dir", "") or ""),
        "note": (
            "Yeni pool_*.yaml GitHub'a eklenince POST /api/v1/queries/pool/sync-github "
            "veya Setup «GitHub'dan cek». pool_nl_saved.yaml yerel kalir."
        ),
    }


def _auth_headers(token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "EXFIN-API-queries-sync",
    }


async def sync_queries_from_github(
    settings: Optional[Settings] = None,
    *,
    force: bool = False,
) -> dict[str, Any]:
    """
    Private/public repo Contents API ile pool_*.yaml indirir → queries_dir.
    force=True: ayni icerik olsa da yazar.
    """
    global _last_sync
    s = settings or get_settings()
    token = (getattr(s, "queries_github_token", "") or "").strip()
    if not token:
        out = {
            "ok": False,
            "error": "QUERIES_GITHUB_TOKEN yok — private/public senkron icin fine-grained PAT (contents:read)",
            "files_written": 0,
            "files_skipped": 0,
        }
        _last_sync = {**out, "at": datetime.now(timezone.utc).isoformat(), "ref": None, "repo": None}
        return out

    owner = (getattr(s, "queries_github_owner", "") or "").strip() or "ferhatdeveloper"
    repo = (getattr(s, "queries_github_repo", "") or "").strip() or "Exfininsight"
    path = (
        getattr(s, "queries_github_path", "") or ""
    ).strip().strip("/") or "services/exfin-api/config/queries"
    ref = (getattr(s, "queries_github_ref", "") or "").strip() or "main"
    dest_root = Path(getattr(s, "queries_dir", "") or "").resolve()
    if not dest_root:
        dest_root = Path.cwd() / "config" / "queries"
    dest_root.mkdir(parents=True, exist_ok=True)

    api_base = f"https://api.github.com/repos/{owner}/{repo}/contents/{path}"
    headers = _auth_headers(token)
    written: list[str] = []
    skipped: list[str] = []
    errors: list[str] = []

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            list_url = f"{api_base}?ref={ref}"
            res = await client.get(list_url, headers=headers)
            if res.status_code == 401:
                raise RuntimeError("GitHub 401 — token gecersiz veya suresi dolmus")
            if res.status_code == 403:
                raise RuntimeError(
                    "GitHub 403 — token yetkisi yok (contents:read) veya rate limit"
                )
            if res.status_code == 404:
                raise RuntimeError(
                    f"GitHub 404 — repo/path bulunamadi veya token private repo icin yetersiz "
                    f"({owner}/{repo}/{path}@{ref})"
                )
            res.raise_for_status()
            listing = res.json()
            if not isinstance(listing, list):
                # Tek dosya dondugunde dict gelir
                listing = [listing]

            for entry in listing:
                if not isinstance(entry, dict):
                    continue
                name = str(entry.get("name") or "")
                etype = str(entry.get("type") or "")
                if etype != "file":
                    continue
                if name.lower() in _SKIP_NAMES:
                    skipped.append(name)
                    continue
                if not _POOL_NAME_RE.match(name):
                    skipped.append(name)
                    continue

                download_url = entry.get("download_url")
                content_b64 = entry.get("content")
                encoding = entry.get("encoding")
                text: Optional[str] = None

                if encoding == "base64" and content_b64:
                    try:
                        text = base64.b64decode(content_b64).decode("utf-8")
                    except Exception as e:
                        errors.append(f"{name}: b64 decode {e}")
                        continue
                elif download_url:
                    # Authenticated download (private raw)
                    dr = await client.get(
                        str(download_url),
                        headers=headers,
                        follow_redirects=True,
                    )
                    if dr.status_code >= 400:
                        # Fallback: GET file contents endpoint
                        file_api = f"{api_base}/{name}?ref={ref}"
                        fr = await client.get(file_api, headers=headers)
                        if fr.status_code >= 400:
                            errors.append(f"{name}: HTTP {dr.status_code}/{fr.status_code}")
                            continue
                        fj = fr.json()
                        if isinstance(fj, dict) and fj.get("encoding") == "base64":
                            text = base64.b64decode(fj["content"]).decode("utf-8")
                        else:
                            errors.append(f"{name}: icerik yok")
                            continue
                    else:
                        text = dr.text
                else:
                    file_api = entry.get("url") or f"{api_base}/{name}?ref={ref}"
                    fr = await client.get(str(file_api), headers=headers)
                    if fr.status_code >= 400:
                        errors.append(f"{name}: HTTP {fr.status_code}")
                        continue
                    fj = fr.json()
                    if isinstance(fj, dict) and fj.get("encoding") == "base64":
                        text = base64.b64decode(fj["content"]).decode("utf-8")
                    else:
                        errors.append(f"{name}: icerik yok")
                        continue

                if text is None:
                    errors.append(f"{name}: bos")
                    continue

                dest = dest_root / name
                if dest.is_file() and not force:
                    try:
                        if dest.read_text(encoding="utf-8") == text:
                            skipped.append(name + " (unchanged)")
                            continue
                    except OSError:
                        pass

                dest.write_text(text, encoding="utf-8")
                written.append(name)
                logger.info(
                    "queries github sync wrote %s (%s/%s@%s)",
                    name,
                    owner,
                    repo,
                    ref,
                )

    except Exception as e:
        # Token'i loglama
        msg = str(e)
        msg = msg.replace(token, _mask_token(token))
        logger.warning("queries github sync failed: %s", msg)
        out = {
            "ok": False,
            "error": msg,
            "files_written": len(written),
            "files_skipped": len(skipped),
            "written": written,
            "skipped": skipped,
            "errors": errors,
            "repo": f"{owner}/{repo}",
            "ref": ref,
            "path": path,
        }
        _last_sync = {
            "ok": False,
            "at": datetime.now(timezone.utc).isoformat(),
            "files_written": len(written),
            "files_skipped": len(skipped),
            "error": msg,
            "ref": ref,
            "repo": f"{owner}/{repo}",
        }
        return out

    ok = len(errors) == 0
    out = {
        "ok": ok or bool(written),
        "error": None if not errors else "; ".join(errors[:5]),
        "files_written": len(written),
        "files_skipped": len(skipped),
        "written": written,
        "skipped": skipped,
        "errors": errors,
        "repo": f"{owner}/{repo}",
        "ref": ref,
        "path": path,
        "local_dir": str(dest_root),
    }
    _last_sync = {
        "ok": out["ok"],
        "at": datetime.now(timezone.utc).isoformat(),
        "files_written": len(written),
        "files_skipped": len(skipped),
        "error": out["error"],
        "ref": ref,
        "repo": f"{owner}/{repo}",
    }
    return out
