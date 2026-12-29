"""Auth helpers — API key / JWT + Logo kullanıcı girişi (firma kodu + user/pass)."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import logging
import time
from typing import Any, Optional

from fastapi import APIRouter, Depends, Form, HTTPException
from pydantic import BaseModel, Field

from app.clients.connections import ConnectionStore, get_connection_store
from app.clients.mssql import MssqlClient, MssqlError, get_mssql_client
from app.config import Settings, get_settings
from app.middleware.auth import require_auth
from app.models.schemas import TokenResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


class LogoLoginRequest(BaseModel):
    firm_code: str = Field(..., description="SaaS / kurulum firma kodu (tenant)")
    username: str = Field(..., description="Logo kullanıcı kodu")
    password: str = Field(..., description="Logo / MSSQL kullanıcı şifresi")
    firm_no: Optional[str] = None
    period: Optional[str] = None
    connection_id: Optional[str] = Field(
        default=None,
        description="firm_connections / logo_connections id — tenant_code ile zorunlu eşleşir",
    )


class LogoIdentifyRequest(BaseModel):
    """Adım 1: firma kodu olmadan kullanıcı + şifre → erişilebilir firma/şube listesi."""

    username: str = Field(..., description="Logo kullanıcı kodu")
    password: str = Field(..., description="Logo / MSSQL kullanıcı şifresi")


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _issue_hs256(payload: dict, secret: str) -> str:
    header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = _b64url(json.dumps(payload, separators=(",", ":")).encode())
    sig = hmac.new(
        secret.encode("utf-8"),
        f"{header}.{body}".encode("ascii"),
        hashlib.sha256,
    ).digest()
    return f"{header}.{body}.{_b64url(sig)}"


def _norm_code(raw: str) -> str:
    return "".join(
        c for c in (raw or "").strip().upper() if c.isalnum() or c in ("_", "-")
    )


def _sql_quote_literal(value: str) -> str:
    """N'...' literal — yalnızca alfasayısal + sınırlı karakterlere izin."""
    cleaned = "".join(
        c for c in (value or "").strip() if c.isalnum() or c in ("_", "-", ".", "@")
    )
    return cleaned.replace("'", "''")


def _passwords_match(given: str, stored: str) -> bool:
    """Tam eşleşme; kopyala-yapıştır boşluğu için strip yedek (boş şifre kabul edilmez)."""
    a = given or ""
    b = stored or ""
    if not a.strip() or not b.strip():
        return False
    if a == b:
        return True
    return a.strip() == b.strip()


def _logo_rest_token_url(base: str) -> str:
    """Katalog: POST /api/v1/token. Base zaten /api/v1 ise yalnızca /token eklenir."""
    b = (base or "").strip().rstrip("/")
    if not b:
        return ""
    low = b.lower()
    if low.endswith("/api/v1"):
        return f"{b}/token"
    if low.endswith("/api"):
        return f"{b}/v1/token"
    return f"{b}/api/v1/token"


def _firm_choice_from_conn(
    conn: Any,
    settings: Settings,
    *,
    env_tenant: str,
    source: str,
) -> Optional[dict[str, Any]]:
    code = _norm_code(getattr(conn, "tenant_code", "") or "") or _norm_code(env_tenant) or "DEFAULT"
    if not code:
        return None
    return {
        "firm_code": code,
        "name": getattr(conn, "name", None) or getattr(settings, "tenant_name", "") or code,
        "api_base_url": getattr(conn, "api_base_url", "") or "",
        "firm_no": getattr(conn, "firm_no", None) or settings.default_firm_no,
        "period": getattr(conn, "period", None) or settings.default_period,
        "connection_id": None if getattr(conn, "id", "") == "env-fallback" else getattr(conn, "id", None),
        "is_default": bool(getattr(conn, "is_default", False)),
        "source": source,
        "database": getattr(conn, "mssql_database", "") or "",
        "mssql_host": getattr(conn, "mssql_host", "") or "",
        "integration_type": "TigerWings",
    }


async def _user_exists_in_logo(
    mssql: MssqlClient,
    username: str,
    **conn_kwargs: Any,
) -> tuple[bool, str]:
    """L_USERS / LG_SLSMAN içinde kullanıcı kodu var mı?"""
    code = _sql_quote_literal(username)
    if not code:
        return False, ""
    lit = code.upper()
    queries = [
        f"""
        SELECT TOP 1
          LTRIM(RTRIM(CAST(CODE AS nvarchar(64)))) AS usercode,
          LTRIM(RTRIM(CAST(ISNULL(NAME, CODE) AS nvarchar(200)))) AS name
        FROM L_USERS WITH (NOLOCK)
        WHERE UPPER(LTRIM(RTRIM(CAST(CODE AS nvarchar(64))))) = N'{lit}'
        """,
        f"""
        SELECT TOP 1
          LTRIM(RTRIM(CAST(SPECODE AS nvarchar(64)))) AS usercode,
          LTRIM(RTRIM(CAST(ISNULL(DEFINITION_, SPECODE) AS nvarchar(200)))) AS name
        FROM LG_SLSMAN WITH (NOLOCK)
        WHERE UPPER(LTRIM(RTRIM(CAST(SPECODE AS nvarchar(64))))) = N'{lit}'
        """,
    ]
    for sql in queries:
        try:
            result = await mssql.execute(
                sql,
                force_refresh=True,
                cache_key=None,
                **conn_kwargs,
            )
            rows = result.get("data") if isinstance(result, dict) else []
            if rows:
                name = str(rows[0].get("name") or rows[0].get("NAME") or code)
                return True, name
        except MssqlError as e:
            logger.debug("logo user lookup skipped: %s", e)
            continue
        except Exception as e:  # noqa: BLE001
            logger.debug("logo user lookup failed: %s", e)
            continue
    return False, ""


async def _try_mssql_user_login(
    mssql: MssqlClient,
    *,
    username: str,
    password: str,
    host: str,
    database: str,
    port: int,
    driver: str,
    encrypt: bool,
    trust: bool,
) -> bool:
    """SQL Server login ile kimlik doğrula (Logo Windows/SQL kullanıcıları)."""
    try:
        await mssql.test_connection(
            host=host,
            database=database,
            port=port,
            user=username,
            password=password,
            driver=driver,
            encrypt=encrypt,
            trust_server_certificate=trust,
        )
        return True
    except Exception as e:  # noqa: BLE001
        logger.debug("mssql user login failed for %s: %s", username, type(e).__name__)
        return False


@router.get("/status")
async def auth_status(
    identity: dict = Depends(require_auth),
    settings: Settings = Depends(get_settings),
):
    return {
        "auth_required": settings.auth_required,
        "api_key_configured": bool(settings.api_key),
        "jwt_configured": bool(settings.jwt_secret),
        "tenant_code": getattr(settings, "tenant_code", "") or "",
        "tenant_name": getattr(settings, "tenant_name", "") or "",
        "identity": {
            "authenticated": identity.get("authenticated"),
            "method": identity.get("method"),
            "sub": identity.get("sub"),
            "firm_code": identity.get("firm_code"),
        },
    }


async def _authenticate_against_conn(
    *,
    mssql: MssqlClient,
    settings: Settings,
    conn: Any,
    username: str,
    password: str,
) -> tuple[Optional[str], str]:
    """
    Bir FirmConnection üzerinde kimlik doğrula.
    Dönüş: (auth_method | None, display_name).
    """
    display_name = username

    if (
        conn.logo_username
        and username.lower() == conn.logo_username.strip().lower()
        and _passwords_match(password, conn.logo_password or "")
    ):
        return "connection_logo", display_name

    if (
        settings.logo_rest_username
        and username.lower() == settings.logo_rest_username.strip().lower()
        and _passwords_match(password, settings.logo_rest_password or "")
    ):
        return "env_logo_rest", display_name

    if (
        settings.logo_object_username
        and username.lower() == settings.logo_object_username.strip().lower()
        and _passwords_match(password, settings.logo_object_password or "")
    ):
        return "env_logo_object", display_name

    if conn.mssql_ready and await _try_mssql_user_login(
        mssql,
        username=username,
        password=password,
        host=conn.mssql_host,
        database=conn.mssql_database,
        port=conn.mssql_port or 1433,
        driver=conn.mssql_driver or settings.mssql_driver,
        encrypt=bool(conn.mssql_encrypt),
        trust=bool(conn.mssql_trust_server_certificate),
    ):
        return "mssql_sql_login", display_name

    if (
        conn.mssql_user
        and username.lower() == conn.mssql_user.strip().lower()
        and _passwords_match(password, conn.mssql_password or "")
    ):
        return "mssql_service_account", display_name

    return None, display_name


async def _try_logo_object_password(
    *,
    username: str,
    password: str,
    firm_no: str,
    period: str,
) -> bool:
    """Logo Object COM Login(user, pass, firm) — no-args yedek yok."""
    try:
        from app.clients.logo_object_adapter import get_logo_object_adapter

        adapter = get_logo_object_adapter()
        result = await asyncio.to_thread(
            adapter.verify_user_login,
            username=username,
            password=password,
            firm_no=firm_no or "001",
            period=period or "01",
        )
        return bool(isinstance(result, dict) and result.get("ok"))
    except Exception as e:  # noqa: BLE001
        logger.debug("logo object login skipped: %s", type(e).__name__)
        return False


async def _try_logo_rest_password(
    settings: Settings,
    *,
    username: str,
    password: str,
    firm_no: str,
    base_url: str = "",
) -> bool:
    """Katalog kanıtı: POST /api/v1/token (grant_type=password)."""
    token_url = _logo_rest_token_url(base_url or settings.logo_rest_base_url or "")
    if not token_url:
        return False
    try:
        import httpx
    except ImportError:
        return False
    body = {
        "grant_type": "password",
        "username": username,
        "password": password,
        "firmno": str(firm_no or settings.default_firm_no or "001"),
    }
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            resp = await client.post(
                token_url,
                data=body,
                headers={
                    "Content-Type": "application/x-www-form-urlencoded",
                    "Accept": "application/json",
                },
            )
        if not (200 <= int(resp.status_code) < 300):
            return False
        try:
            payload = resp.json()
        except Exception:
            return False
        if not isinstance(payload, dict):
            return False
        token = payload.get("access_token") or payload.get("accessToken")
        return bool(token)
    except Exception as e:  # noqa: BLE001
        logger.debug("logo rest token skipped: %s", type(e).__name__)
        return False


async def _verify_logo_erp_credentials(
    settings: Settings,
    *,
    username: str,
    password: str,
    connections: list[Any],
) -> Optional[str]:
    """
    Logo ERP uygulama şifresi: Object COM Login, yoksa REST token.
    MSSQL L_USERS şifre kolonu katalogda yok — uydurulmaz.
    """
    seen: set[tuple[str, str, str]] = set()
    candidates: list[tuple[str, str, str]] = []
    for conn in connections or []:
        firm = str(getattr(conn, "firm_no", None) or settings.default_firm_no or "001")
        per = str(getattr(conn, "period", None) or settings.default_period or "01")
        rest = str(getattr(conn, "logo_rest_base_url", "") or settings.logo_rest_base_url or "")
        key = (firm, per, rest)
        if key in seen:
            continue
        seen.add(key)
        candidates.append(key)
    if not candidates:
        candidates.append(
            (
                str(settings.default_firm_no or "001"),
                str(settings.default_period or "01"),
                str(settings.logo_rest_base_url or ""),
            )
        )

    for firm, per, rest in candidates:
        if await _try_logo_object_password(
            username=username,
            password=password,
            firm_no=firm,
            period=per,
        ):
            return "logo_object"
        if await _try_logo_rest_password(
            settings,
            username=username,
            password=password,
            firm_no=firm,
            base_url=rest,
        ):
            return "logo_rest"
    return None


async def _enrich_display_name(
    mssql: MssqlClient,
    conn: Any,
    username: str,
    display_name: str,
) -> str:
    if not conn.mssql_ready:
        return display_name
    exists, name = await _user_exists_in_logo(
        mssql,
        username,
        host=conn.mssql_host,
        database=conn.mssql_database,
        port=conn.mssql_port,
        user=conn.mssql_user,
        password=conn.mssql_password,
        driver=conn.mssql_driver,
        encrypt=conn.mssql_encrypt,
        trust_server_certificate=conn.mssql_trust_server_certificate,
    )
    if exists and name:
        return name
    return display_name


async def _pg_user_firm_access(settings: Settings, username: str) -> list[dict[str, Any]]:
    """Merkez DB: logo_usercode → user_firm_access satırları (multi-API)."""
    url = (getattr(settings, "pg_url", None) or "").strip()
    if not url:
        return []
    try:
        import asyncpg  # type: ignore
    except ImportError:
        return []
    try:
        conn = await asyncpg.connect(url)
        try:
            rows = await conn.fetch(
                """
                SELECT
                  ufa.firm_code,
                  COALESCE(NULLIF(trim(ufa.branch_label), ''), t.name, ufa.firm_code) AS name,
                  COALESCE(NULLIF(trim(ufa.api_base_url), ''),
                           NULLIF(trim(lc.api_base_url), ''), '') AS api_base_url,
                  COALESCE(ufa.firm_no, t.logo_firm_no, '001') AS firm_no,
                  COALESCE(ufa.period, t.default_period, '01') AS period,
                  ufa.connection_id::text AS connection_id,
                  ufa.is_default,
                  t.id::text AS tenant_id
                FROM users u
                JOIN user_firm_access ufa ON ufa.user_id = u.id AND ufa.is_active = true
                JOIN tenants t ON t.id = ufa.tenant_id
                LEFT JOIN logo_connections lc ON lc.id = ufa.connection_id
                WHERE u.is_active = true
                  AND lower(COALESCE(u.logo_usercode, '')) = lower($1)
                ORDER BY ufa.is_default DESC, ufa.firm_code ASC
                """,
                username.strip(),
            )
            return [dict(r) for r in rows]
        finally:
            await conn.close()
    except Exception as e:  # noqa: BLE001
        logger.debug("user_firm_access lookup skipped: %s", type(e).__name__)
        return []


@router.post("/login", response_model=TokenResponse)
async def login(
    username: str = Form(...),
    password: str = Form(...),
    settings: Settings = Depends(get_settings),
):
    """
    Optional local login for tooling. Prefer services/auth for SaaS users.
    Accepts API_KEY as password when username is 'api' or matches LOGO_REST_USERNAME.
    """
    if not settings.jwt_secret and not settings.api_key:
        raise HTTPException(
            status_code=503,
            detail="Configure JWT_SECRET or API_KEY for local login",
        )

    ok = False
    if settings.api_key and password == settings.api_key:
        ok = True
    if (
        settings.logo_rest_username
        and username == settings.logo_rest_username
        and password == (settings.logo_rest_password or "")
    ):
        ok = True
    if username == "api" and settings.api_key and password == settings.api_key:
        ok = True

    if not ok:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    secret = settings.jwt_secret or settings.api_key
    token = _issue_hs256(
        {
            "sub": username,
            "iat": int(time.time()),
            "exp": int(time.time()) + 86400,
            "firm_code": getattr(settings, "tenant_code", "") or "DEFAULT",
        },
        secret,
    )
    return TokenResponse(access_token=token)


@router.post("/logo-identify")
async def logo_identify(
    body: LogoIdentifyRequest,
    settings: Settings = Depends(get_settings),
    store: ConnectionStore = Depends(get_connection_store),
    mssql: MssqlClient = Depends(get_mssql_client),
):
    """
    Adım 1 (RetailEX checkLoginPassword benzeri): firma kodu YOK.
    Kullanıcı + şifre → erişilebilir firma/şube listesi (multi-API url dahil).
    JWT vermez; firma seçimi sonrası /logo-login.
    """
    username = (body.username or "").strip()
    password = body.password or ""
    if not username or not password.strip():
        raise HTTPException(status_code=400, detail="username ve password gerekli")

    # Kurulum tenant'ı için merkez lisans (pasif / süresi dolmuş)
    license_info: dict[str, Any] | None = None
    env_tenant = _norm_code(getattr(settings, "tenant_code", "") or "")
    if getattr(settings, "merkez_license_enforced", True) and env_tenant:
        from app.merkez_license import fetch_merkez_license, license_block_reason

        lic = await fetch_merkez_license(
            env_tenant,
            merkez_rest_url=getattr(settings, "merkez_rest_url", "") or "",
        )
        if lic is not None:
            block = license_block_reason(lic)
            if block:
                raise HTTPException(status_code=403, detail=block)
            license_info = {
                "code": lic.code,
                "max_users": lic.max_users,
                "license_expiry": lic.license_expiry.isoformat() if lic.license_expiry else None,
                "active_seats": None,
            }

    firms: list[dict[str, Any]] = []
    seen: set[str] = set()
    display_name = username

    # 1) Merkez ACL (user_firm_access) — şifre ayrıca connection probe ile doğrulanır
    acl_rows = await _pg_user_firm_access(settings, username)

    # 2) Yerel / PG bağlantıları üzerinde kimlik dene
    connections = await store.list_connections(include_inactive=False)
    # Setup tek-tenant: firm_connections boşsa .env MSSQL + LOGO_* (env-fallback)
    if not connections and getattr(settings, "allow_env_connection_fallback", True):
        fb = store.env_fallback(tenant_code=env_tenant or None)
        if fb and (fb.mssql_ready or fb.logo_username):
            connections = [fb]

    from app.merkez_logo import hydrate_conn_logo_from_merkez

    hydrated: list[Any] = []
    for conn in connections:
        hydrated.append(await hydrate_conn_logo_from_merkez(settings, conn))
    connections = hydrated

    matched_any = False
    for conn in connections:
        if not conn.mssql_ready and not conn.logo_username:
            continue
        method, _ = await _authenticate_against_conn(
            mssql=mssql,
            settings=settings,
            conn=conn,
            username=username,
            password=password,
        )
        if not method:
            continue
        matched_any = True
        display_name = await _enrich_display_name(mssql, conn, username, display_name)
        choice = _firm_choice_from_conn(
            conn,
            settings,
            env_tenant=env_tenant,
            source="connection" if conn.id != "env-fallback" else "env_fallback",
        )
        if not choice:
            continue
        key = f"{choice['firm_code']}|{(choice.get('api_base_url') or '').lower()}"
        if choice["firm_code"] and key not in seen:
            seen.add(key)
            firms.append(choice)

    # 2b) Connection listesi boş / eşleşmedi ama .env Logo kimliği tuttu → tek firma
    if not firms:
        env_user = (
            (settings.logo_object_username or settings.logo_rest_username or "")
            .strip()
        )
        env_pass = settings.logo_object_password or settings.logo_rest_password or ""
        if (
            env_user
            and username.lower() == env_user.lower()
            and _passwords_match(password, env_pass)
        ):
            fb = store.env_fallback(tenant_code=env_tenant or None)
            code = _norm_code(env_tenant) or (
                _norm_code(fb.tenant_code) if fb else ""
            ) or "DEFAULT"
            firms.append(
                {
                    "firm_code": code,
                    "name": getattr(settings, "tenant_name", "") or code,
                    "api_base_url": "",
                    "firm_no": (fb.firm_no if fb else None) or settings.default_firm_no,
                    "period": (fb.period if fb else None) or settings.default_period,
                    "connection_id": None,
                    "is_default": True,
                    "source": "env_logo",
                    "database": (fb.mssql_database if fb else None) or settings.mssql_database or "",
                    "mssql_host": (fb.mssql_host if fb else None) or settings.mssql_host or "",
                    "integration_type": "TigerWings",
                }
            )
            matched_any = True

    # 2c) Kurulum servis hesabı değilse Logo ERP şifresini Object/REST ile doğrula
    if not firms:
        erp_method = await _verify_logo_erp_credentials(
            settings,
            username=username,
            password=password,
            connections=connections,
        )
        if erp_method:
            matched_any = True
            for conn in connections:
                if not conn.mssql_ready and not conn.logo_username:
                    continue
                display_name = await _enrich_display_name(
                    mssql, conn, username, display_name
                )
                choice = _firm_choice_from_conn(
                    conn,
                    settings,
                    env_tenant=env_tenant,
                    source=erp_method,
                )
                if not choice:
                    continue
                key = f"{choice['firm_code']}|{(choice.get('api_base_url') or '').lower()}"
                if choice["firm_code"] and key not in seen:
                    seen.add(key)
                    firms.append(choice)
            if not firms:
                fb = store.env_fallback(tenant_code=env_tenant or None)
                if fb:
                    choice = _firm_choice_from_conn(
                        fb,
                        settings,
                        env_tenant=env_tenant,
                        source=erp_method,
                    )
                    if choice:
                        firms.append(choice)

    # ACL satırlarını birleştir (uzak şube API URL'leri)
    if acl_rows:
        # ACL varsa: şifre en az bir connection'da tuttuysa veya tek env login
        env_ok = False
        if (
            settings.logo_rest_username
            and username.lower() == settings.logo_rest_username.strip().lower()
            and _passwords_match(password, settings.logo_rest_password or "")
        ):
            env_ok = True
        if not matched_any and not env_ok and firms:
            pass
        if matched_any or env_ok or firms:
            for row in acl_rows:
                code = _norm_code(str(row.get("firm_code") or ""))
                api = str(row.get("api_base_url") or "").strip().rstrip("/")
                key = f"{code}|{api.lower()}"
                if not code or key in seen:
                    continue
                seen.add(key)
                firms.append(
                    {
                        "firm_code": code,
                        "name": str(row.get("name") or code),
                        "api_base_url": api,
                        "firm_no": str(row.get("firm_no") or "001"),
                        "period": str(row.get("period") or "01"),
                        "connection_id": row.get("connection_id"),
                        "is_default": bool(row.get("is_default")),
                        "source": "user_firm_access",
                        "database": str(row.get("database") or row.get("mssql_database") or ""),
                        "mssql_host": str(row.get("mssql_host") or ""),
                        "integration_type": "TigerWings",
                    }
                )
            if env_ok and not matched_any:
                matched_any = True

    if not firms:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    firms.sort(key=lambda f: (not f.get("is_default"), str(f.get("name") or "")))
    out: dict[str, Any] = {
        "ok": True,
        "user": {"username": username, "name": display_name},
        "firms": firms,
        "count": len(firms),
    }
    if license_info:
        out["license"] = license_info
    return out


@router.post("/logo-login")
async def logo_login(
    body: LogoLoginRequest,
    settings: Settings = Depends(get_settings),
    store: ConnectionStore = Depends(get_connection_store),
    mssql: MssqlClient = Depends(get_mssql_client),
):
    """
    Adım 2: seçilen firma kodu + Logo kullanıcı / şifre → JWT.

    Doğrulama sırası:
    1) Tenant bağlantısı (firm_connections / env)
    2) Bağlantıdaki kayıtlı logo_username/password eşleşmesi
    3) MSSQL SQL login (verilen user/pass ile tenant DB)
    4) Logo ERP şifresi: Object COM Login, yoksa REST POST /api/v1/token
    """
    if not settings.jwt_secret and not settings.api_key:
        raise HTTPException(
            status_code=503,
            detail="JWT_SECRET veya API_KEY gerekli",
        )

    firm_code = _norm_code(body.firm_code)
    username = (body.username or "").strip()
    password = body.password or ""
    if len(firm_code) < 2:
        raise HTTPException(status_code=400, detail="firm_code gerekli (min 2)")
    if not username or not password.strip():
        raise HTTPException(status_code=400, detail="username ve password gerekli")

    # Env tenant kısıtı: kurulumda tek firma varsa kod eşleşmeli
    env_code = _norm_code(getattr(settings, "tenant_code", "") or "")
    if env_code and firm_code != env_code:
        conn_probe = await store.resolve(
            tenant_code=firm_code,
            allow_env_fallback=False,
        )
        if not conn_probe:
            raise HTTPException(
                status_code=401,
                detail="Invalid firm code or credentials",
            )

    conn = await store.resolve(
        tenant_code=firm_code,
        firm_no=body.firm_no,
        period=body.period,
        connection_id=body.connection_id,
        allow_env_fallback=settings.allow_env_connection_fallback,
    )
    if not conn or not conn.mssql_ready:
        raise HTTPException(
            status_code=401,
            detail="Firma baglantisi bulunamadi — once Setup ile merkez DB kaydedin",
        )
    from app.merkez_logo import hydrate_conn_logo_from_merkez

    conn = await hydrate_conn_logo_from_merkez(settings, conn)
    # connection_id gönderildiyse tenant_code ile zorunlu eşleşsin
    if body.connection_id and conn.tenant_code and _norm_code(conn.tenant_code) != firm_code:
        raise HTTPException(
            status_code=401,
            detail="connection_id tenant_code ile uyusmuyor",
        )

    firm_no = body.firm_no or conn.firm_no or settings.default_firm_no
    period = body.period or conn.period or settings.default_period

    auth_method, display_name = await _authenticate_against_conn(
        mssql=mssql,
        settings=settings,
        conn=conn,
        username=username,
        password=password,
    )
    if not auth_method:
        auth_method = await _verify_logo_erp_credentials(
            settings,
            username=username,
            password=password,
            connections=[conn],
        )
    if not auth_method:
        raise HTTPException(status_code=401, detail="Invalid firm code or credentials")

    if auth_method != "connection_logo":
        display_name = await _enrich_display_name(mssql, conn, username, display_name)

    license_payload: dict[str, Any] | None = None
    if getattr(settings, "merkez_license_enforced", True):
        from app.merkez_license import (
            active_seat_count,
            fetch_merkez_license,
            license_block_reason,
            try_acquire_seat,
        )

        lic = await fetch_merkez_license(
            firm_code,
            merkez_rest_url=getattr(settings, "merkez_rest_url", "") or "",
        )
        if lic is not None:
            block = license_block_reason(lic)
            if block:
                raise HTTPException(status_code=403, detail=block)
            ok_seat, seat_msg = try_acquire_seat(
                firm_code, username, max_users=lic.max_users, ttl_sec=86400
            )
            if not ok_seat:
                raise HTTPException(status_code=403, detail=seat_msg)
            license_payload = {
                "max_users": lic.max_users,
                "license_expiry": lic.license_expiry.isoformat() if lic.license_expiry else None,
                "active_seats": active_seat_count(firm_code),
            }

    # Logo ADMIN (veya bağlantıdaki servis Logo kullanıcısı) → BI admin
    is_logo_admin = username.strip().upper() == "ADMIN" or (
        bool(conn.logo_username)
        and username.strip().lower() == conn.logo_username.strip().lower()
    )
    jwt_role = "exfin_admin" if is_logo_admin else "exfin_user"
    app_role = "tenant_admin" if is_logo_admin else "user"

    # PG tenants.id — connection_id ile karıştırma (kullanıcı listesi boş kalmasın)
    resolved_tenant_id = conn.tenant_id
    if not resolved_tenant_id and settings.pg_url:
        try:
            import asyncpg  # type: ignore

            pg = await asyncpg.connect(settings.pg_url)
            try:
                tid = await pg.fetchval(
                    "SELECT id FROM tenants WHERE lower(code) = lower($1)",
                    firm_code,
                )
                if not tid:
                    tid = await pg.fetchval(
                        """
                        INSERT INTO tenants (code, name, status, logo_firm_no, default_period, plan)
                        VALUES ($1, $2, 'active', $3, $4, 'standard')
                        ON CONFLICT (code) DO UPDATE SET updated_at = NOW()
                        RETURNING id
                        """,
                        firm_code,
                        conn.name or firm_code,
                        str(firm_no),
                        str(period),
                    )
                if tid:
                    resolved_tenant_id = str(tid)
            finally:
                await pg.close()
        except Exception as e:  # noqa: BLE001
            logger.warning("logo-login tenant resolve skipped: %s", e)

    secret = settings.jwt_secret or settings.api_key
    token = _issue_hs256(
        {
            "sub": username,
            "name": display_name,
            "role": jwt_role,
            "app_role": app_role,
            "firm_code": firm_code,
            "firm_no": str(firm_no).zfill(3) if str(firm_no).isdigit() else str(firm_no),
            "period": str(period).zfill(2) if str(period).isdigit() else str(period),
            "tenant_id": resolved_tenant_id,
            "connection_id": conn.id if conn.id != "env-fallback" else None,
            "auth_method": auth_method,
            "api_base_url": getattr(conn, "api_base_url", "") or "",
            "iat": int(time.time()),
            "exp": int(time.time()) + 86400,
        },
        secret,
    )

    out: dict[str, Any] = {
        "access_token": token,
        "token_type": "bearer",
        "auth_method": auth_method,
        "user": {
            "username": username,
            "name": display_name,
            "sub": username,
            "role": jwt_role,
            "app_role": app_role,
            "firm_code": firm_code,
            "firm_no": str(firm_no),
        },
        "tenant": {
            "code": firm_code,
            "name": conn.name or getattr(settings, "tenant_name", "") or firm_code,
            "logo_firm_no": str(firm_no),
            "default_period": str(period),
            "connection_id": conn.id if conn.id != "env-fallback" else None,
            "tenant_id": resolved_tenant_id,
            "api_base_url": getattr(conn, "api_base_url", "") or "",
        },
    }
    if license_payload:
        out["license"] = license_payload
    return out


@router.get("/me")
async def me(identity: dict = Depends(require_auth)):
    return identity
