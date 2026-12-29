"""Logo identify/login: servis hesabı + Logo ERP şifre doğrulama (mock)."""

from __future__ import annotations

import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.clients.connections import FirmConnection, get_connection_store
from app.clients.mssql import get_mssql_client
from app.config import get_settings
from app.clients.logo_object_adapter import LogoObjectAdapter, _com_login_rejected
from app.routers.auth import (
    _logo_rest_token_url,
    _passwords_match,
    router as auth_router,
)


def _conn(**kwargs) -> FirmConnection:
    data = dict(
        id="c1",
        tenant_code="IPEK",
        name="Ipek",
        firm_no="001",
        period="01",
        mssql_host="127.0.0.1",
        mssql_database="LOGO",
        mssql_user="sa",
        mssql_password="sql-secret",
        logo_username="ADMIN",
        logo_password="setup-secret",
        is_default=True,
        is_active=True,
    )
    data.update(kwargs)
    return FirmConnection(**data)


class PasswordMatchTests(unittest.TestCase):
    def test_exact_and_strip(self):
        self.assertTrue(_passwords_match("abc", "abc"))
        self.assertTrue(_passwords_match(" abc ", "abc"))
        self.assertFalse(_passwords_match("abc", "abd"))
        self.assertFalse(_passwords_match("", ""))
        self.assertFalse(_passwords_match("  ", "  "))

    def test_rest_token_url(self):
        self.assertEqual(
            _logo_rest_token_url("http://127.0.0.1:32001/api/v1"),
            "http://127.0.0.1:32001/api/v1/token",
        )
        self.assertEqual(
            _logo_rest_token_url("http://127.0.0.1:32001"),
            "http://127.0.0.1:32001/api/v1/token",
        )
        self.assertEqual(_logo_rest_token_url(""), "")

    def test_com_login_rejected(self):
        self.assertTrue(_com_login_rejected(False))
        self.assertTrue(_com_login_rejected(0))
        self.assertTrue(_com_login_rejected("False"))
        self.assertFalse(_com_login_rejected(True))
        self.assertFalse(_com_login_rejected(None))
        self.assertFalse(_com_login_rejected(1))

    def test_verify_user_login_skips_non_windows(self):
        adapter = LogoObjectAdapter()
        result = adapter.verify_user_login(
            username="LOGO",
            password="erp-secret",
            firm_no="001",
            period="01",
        )
        self.assertFalse(result.get("ok"))


class LogoIdentifyErpTests(unittest.TestCase):
    def setUp(self):
        get_settings.cache_clear()
        self.app = FastAPI()
        self.app.include_router(auth_router)
        self.conn = _conn()
        store = SimpleNamespace(
            list_connections=AsyncMock(return_value=[self.conn]),
            env_fallback=lambda tenant_code=None: self.conn,
            resolve=AsyncMock(return_value=self.conn),
        )
        mssql = SimpleNamespace(
            execute=AsyncMock(return_value={"data": []}),
            test_connection=AsyncMock(side_effect=Exception("no sql login")),
        )
        settings = SimpleNamespace(
            auth_required=False,
            api_key="",
            jwt_secret="test-jwt-secret-for-logo-auth-32chars",
            tenant_code="IPEK",
            tenant_name="Ipek",
            default_firm_no="001",
            default_period="01",
            allow_env_connection_fallback=True,
            merkez_license_enforced=False,
            logo_rest_username="ADMIN",
            logo_rest_password="setup-secret",
            logo_object_username="ADMIN",
            logo_object_password="setup-secret",
            logo_rest_base_url="",
            mssql_driver="ODBC Driver 17 for SQL Server",
            pg_url="",
        )
        self.app.dependency_overrides[get_connection_store] = lambda: store
        self.app.dependency_overrides[get_mssql_client] = lambda: mssql
        self.app.dependency_overrides[get_settings] = lambda: settings
        self.client = TestClient(self.app)

    def tearDown(self):
        self.app.dependency_overrides.clear()
        get_settings.cache_clear()

    def test_setup_service_account_still_works(self):
        with patch(
            "app.routers.auth._verify_logo_erp_credentials",
            new=AsyncMock(return_value=None),
        ):
            res = self.client.post(
                "/api/v1/auth/logo-identify",
                json={"username": "ADMIN", "password": "setup-secret"},
            )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertTrue(body.get("ok"))
        self.assertGreaterEqual(body.get("count") or 0, 1)

    def test_logo_erp_user_accepted_when_object_or_rest_ok(self):
        with patch(
            "app.routers.auth._verify_logo_erp_credentials",
            new=AsyncMock(return_value="logo_object"),
        ):
            res = self.client.post(
                "/api/v1/auth/logo-identify",
                json={"username": "LOGO", "password": "erp-secret"},
            )
        self.assertEqual(res.status_code, 200, res.text)
        firms = res.json().get("firms") or []
        self.assertTrue(firms)
        self.assertEqual(firms[0].get("source"), "logo_object")

    def test_unknown_logo_user_rejected_when_erp_fails(self):
        with patch(
            "app.routers.auth._verify_logo_erp_credentials",
            new=AsyncMock(return_value=None),
        ):
            res = self.client.post(
                "/api/v1/auth/logo-identify",
                json={"username": "LOGO", "password": "wrong"},
            )
        self.assertEqual(res.status_code, 401)

    def test_logo_login_uses_erp_verify(self):
        with patch(
            "app.routers.auth._verify_logo_erp_credentials",
            new=AsyncMock(return_value="logo_object"),
        ), patch(
            "app.routers.auth._enrich_display_name",
            new=AsyncMock(side_effect=lambda mssql, conn, username, display: display),
        ):
            res = self.client.post(
                "/api/v1/auth/logo-login",
                json={
                    "firm_code": "IPEK",
                    "username": "LOGO",
                    "password": "erp-secret",
                },
            )
        self.assertEqual(res.status_code, 200, res.text)
        body = res.json()
        self.assertTrue(body.get("access_token"))
        self.assertEqual(body.get("auth_method"), "logo_object")


if __name__ == "__main__":
    unittest.main()
