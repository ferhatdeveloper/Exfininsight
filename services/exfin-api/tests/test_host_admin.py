"""Host admin: Mac/Linux 501, auth zorunlu, confirm bayrağı, servis koruması."""

from __future__ import annotations

import hashlib
import hmac
import json
import sys
import time
import unittest
from base64 import urlsafe_b64encode

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.clients.windows_host import (
    HostAdminError,
    is_api_self_service,
    is_blocked_account,
    is_critical_os_service,
    list_sessions,
    list_windows_services,
    normalize_service_name,
    normalize_username,
    restart_server,
    restart_windows_service,
    set_local_password,
    status,
)
from app.config import get_settings
from app.middleware.host_admin import identity_is_host_admin
from app.routers.host_admin import router as host_router


def _b64url(data: bytes) -> str:
    return urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _jwt(payload: dict, secret: str) -> str:
    header = _b64url(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = _b64url(json.dumps(payload, separators=(",", ":")).encode())
    sig = hmac.new(secret.encode("utf-8"), f"{header}.{body}".encode("ascii"), hashlib.sha256).digest()
    return f"{header}.{body}.{_b64url(sig)}"


def _app() -> FastAPI:
    app = FastAPI()
    app.include_router(host_router)
    return app


class HostAdminUnitTests(unittest.TestCase):
    def test_status_reports_platform(self) -> None:
        st = status()
        self.assertIn("windows", st)
        self.assertEqual(st["windows"], sys.platform == "win32")
        if sys.platform != "win32":
            self.assertFalse(st["ok"])
            self.assertIn("Windows", st.get("error") or "")

    def test_non_windows_sessions_raise(self) -> None:
        if sys.platform == "win32":
            self.skipTest("Windows host")
        with self.assertRaises(HostAdminError) as ctx:
            list_sessions()
        self.assertEqual(ctx.exception.status_code, 501)

    def test_non_windows_restart_and_password(self) -> None:
        if sys.platform == "win32":
            self.skipTest("Windows host")
        with self.assertRaises(HostAdminError) as ctx:
            restart_server(delay_sec=10)
        self.assertEqual(ctx.exception.status_code, 501)
        with self.assertRaises(HostAdminError) as ctx2:
            set_local_password("Administrator", "not-logged")
        self.assertEqual(ctx2.exception.status_code, 501)

    def test_non_windows_services_raise(self) -> None:
        if sys.platform == "win32":
            self.skipTest("Windows host")
        with self.assertRaises(HostAdminError) as ctx:
            list_windows_services()
        self.assertEqual(ctx.exception.status_code, 501)
        with self.assertRaises(HostAdminError) as ctx2:
            restart_windows_service("ExfinApiWorker")
        self.assertEqual(ctx2.exception.status_code, 501)

    def test_username_and_blocked(self) -> None:
        self.assertEqual(normalize_username("Administrator"), "Administrator")
        self.assertTrue(is_blocked_account("SYSTEM"))
        self.assertTrue(is_blocked_account(r"NT AUTHORITY\SYSTEM"))
        with self.assertRaises(HostAdminError):
            normalize_username("bad;user")

    def test_service_names_and_flags(self) -> None:
        self.assertEqual(normalize_service_name("ExfinApi"), "ExfinApi")
        self.assertEqual(
            normalize_service_name("SQL Server (MSSQLSERVER)"),
            "SQL Server (MSSQLSERVER)",
        )
        with self.assertRaises(HostAdminError):
            normalize_service_name("bad;svc")
        self.assertTrue(is_api_self_service("ExfinApi"))
        self.assertTrue(is_api_self_service("ExfinInsightApi"))
        self.assertFalse(is_api_self_service("ExfinApiWorker"))
        self.assertFalse(is_critical_os_service("ExfinCloudflared"))
        self.assertTrue(is_critical_os_service("RpcSs"))

    def test_admin_identity(self) -> None:
        self.assertTrue(identity_is_host_admin({"role": "exfin_admin", "sub": "x"}))
        self.assertTrue(identity_is_host_admin({"sub": "ADMIN", "role": "exfin_user"}))
        self.assertFalse(identity_is_host_admin({"role": "exfin_user", "sub": "AYSE"}))


class HostAdminHttpTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(_app())
        cls.settings = get_settings()

    def _admin_headers(self) -> dict[str, str]:
        token = _jwt(
            {
                "sub": "ADMIN",
                "role": "exfin_admin",
                "app_role": "tenant_admin",
                "exp": int(time.time()) + 3600,
            },
            self.settings.jwt_secret,
        )
        return {"Authorization": f"Bearer {token}"}

    def test_status_requires_auth_even_if_auth_required_false(self) -> None:
        r = self.client.get("/api/v1/host/status")
        self.assertEqual(r.status_code, 401)

    def test_user_jwt_forbidden(self) -> None:
        token = _jwt(
            {
                "sub": "AYSE",
                "role": "exfin_user",
                "app_role": "user",
                "exp": int(time.time()) + 3600,
            },
            self.settings.jwt_secret,
        )
        r = self.client.get(
            "/api/v1/host/status",
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(r.status_code, 403)

    def test_admin_jwt_status_ok_or_non_windows(self) -> None:
        r = self.client.get("/api/v1/host/status", headers=self._admin_headers())
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertIn("windows", body)
        self.assertIn("server", body)
        self.assertIn("hostname", body["server"])
        self.assertIn("tenant_code", body["server"])
        self.assertIn("server_id", body["server"])
        self.assertEqual(body["server"].get("host_admin_base"), "/api/v1/host")
        if sys.platform != "win32":
            s = self.client.get("/api/v1/host/sessions", headers=self._admin_headers())
            self.assertEqual(s.status_code, 501)
            svc = self.client.get("/api/v1/host/services", headers=self._admin_headers())
            self.assertEqual(svc.status_code, 501)

    def test_restart_requires_confirm(self) -> None:
        r = self.client.post(
            "/api/v1/host/restart",
            headers=self._admin_headers(),
            json={"confirm": False, "delay_sec": 15},
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("confirm", (r.json().get("detail") or "").lower())

    def test_service_restart_requires_confirm(self) -> None:
        r = self.client.post(
            "/api/v1/host/services/ExfinApiWorker/restart",
            headers=self._admin_headers(),
            json={"confirm": False},
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("confirm", (r.json().get("detail") or "").lower())

    def test_critical_service_requires_extra_confirm(self) -> None:
        r = self.client.post(
            "/api/v1/host/services/RpcSs/restart",
            headers=self._admin_headers(),
            json={"confirm": True, "confirm_critical": False},
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("confirm_critical", (r.json().get("detail") or "").lower())

    def test_services_unauthenticated(self) -> None:
        r = self.client.get("/api/v1/host/services")
        self.assertEqual(r.status_code, 401)


if __name__ == "__main__":
    unittest.main()
