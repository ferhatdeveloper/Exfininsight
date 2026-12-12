"""At-rest encryption for MSSQL / Logo passwords (Fernet).

Key kaynak sırası:
1) CREDENTIALS_ENCRYPTION_KEY (url-safe base64 Fernet key veya ham secret)
2) JWT_SECRET (SHA-256 → Fernet key)

Şifreler log/response'ta asla düz metin dönmez.
"""

from __future__ import annotations

import base64
import hashlib
import logging
from typing import Any, Optional

logger = logging.getLogger(__name__)

_PREFIX = "enc:v1:"


def _fernet(key_material: str):
    try:
        from cryptography.fernet import Fernet
    except ImportError as e:
        raise RuntimeError(
            "cryptography paketi gerekli: pip install cryptography"
        ) from e

    raw = (key_material or "").strip()
    if not raw:
        raise RuntimeError("CREDENTIALS_ENCRYPTION_KEY or JWT_SECRET required")

    # Already a Fernet key?
    try:
        return Fernet(raw.encode("utf-8") if isinstance(raw, str) else raw)
    except Exception:
        pass

    digest = hashlib.sha256(raw.encode("utf-8")).digest()
    key = base64.urlsafe_b64encode(digest)
    return Fernet(key)


def encrypt_secret(plaintext: Optional[str], key_material: str) -> str:
    if plaintext is None or plaintext == "":
        return ""
    if str(plaintext).startswith(_PREFIX):
        return str(plaintext)
    token = _fernet(key_material).encrypt(str(plaintext).encode("utf-8"))
    return _PREFIX + token.decode("ascii")


def decrypt_secret(ciphertext: Optional[str], key_material: str) -> str:
    if ciphertext is None or ciphertext == "":
        return ""
    text = str(ciphertext)
    if not text.startswith(_PREFIX):
        # Legacy / plaintext fallback (dev only) — never log value
        return text
    token = text[len(_PREFIX) :].encode("ascii")
    return _fernet(key_material).decrypt(token).decode("utf-8")


_SECRET_KEYS = {
    "password",
    "mssql_password",
    "logo_password",
    "logo_token",
    "api_key",
    "token",
    "pwd",
    "mssql_password_encrypted",
    "logo_password_encrypted",
    "logo_token_encrypted",
    "password_encrypted",
    "api_key_encrypted",
}


def redact_secrets(obj: Any) -> Any:
    """Recursively mask secret-looking fields for API responses / logs."""
    if isinstance(obj, dict):
        out = {}
        for k, v in obj.items():
            lk = str(k).lower()
            if lk in _SECRET_KEYS or lk.endswith("_password") or lk.endswith("_token"):
                if v in (None, "", "***"):
                    out[k] = v
                else:
                    out[k] = "***"
            else:
                out[k] = redact_secrets(v)
        return out
    if isinstance(obj, list):
        return [redact_secrets(x) for x in obj]
    return obj
