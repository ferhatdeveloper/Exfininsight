"""Merkez Logo sırları: yerel doluysa ezilmez; boşsa merkez doldurur."""

from __future__ import annotations

import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from app.merkez_logo import (
    MerkezLogoSecrets,
    apply_logo_secrets_to_conn,
    hydrate_conn_logo_from_merkez,
)


class ApplySecretsTests(unittest.TestCase):
    def test_fills_empty_fields(self) -> None:
        conn = SimpleNamespace(
            logo_username="",
            logo_password="",
            firm_no="",
            period="",
            logo_rest_base_url="",
        )
        secrets = MerkezLogoSecrets(
            code="ipek",
            logo_username="ADMIN",
            logo_password="from-merkez",
            logo_firm_nr=1,
            logo_period_nr=1,
            logo_rest_api_url="http://127.0.0.1:32001/api/v1",
        )
        apply_logo_secrets_to_conn(conn, secrets)
        self.assertEqual(conn.logo_username, "ADMIN")
        self.assertEqual(conn.logo_password, "from-merkez")
        self.assertEqual(conn.firm_no, "001")
        self.assertEqual(conn.period, "01")
        self.assertEqual(conn.logo_rest_base_url, "http://127.0.0.1:32001/api/v1")

    def test_keeps_local_password(self) -> None:
        conn = SimpleNamespace(
            logo_username="LOCAL",
            logo_password="local-secret",
            firm_no="002",
            period="02",
            logo_rest_base_url="http://local",
        )
        secrets = MerkezLogoSecrets(
            code="ipek",
            logo_username="ADMIN",
            logo_password="from-merkez",
            logo_firm_nr=9,
            logo_period_nr=3,
        )
        apply_logo_secrets_to_conn(conn, secrets)
        self.assertEqual(conn.logo_username, "LOCAL")
        self.assertEqual(conn.logo_password, "local-secret")
        self.assertEqual(conn.firm_no, "002")


class HydrateTests(unittest.IsolatedAsyncioTestCase):
    async def test_skips_fetch_when_local_complete(self) -> None:
        conn = SimpleNamespace(
            tenant_code="IPEK",
            logo_username="ADMIN",
            logo_password="local-secret",
        )
        settings = SimpleNamespace(
            tenant_code="IPEK",
            merkez_bridge_url="",
            merkez_register_token="",
        )
        with patch(
            "app.merkez_logo.fetch_merkez_logo_secrets", new_callable=AsyncMock
        ) as fetch:
            out = await hydrate_conn_logo_from_merkez(settings, conn)
        fetch.assert_not_called()
        self.assertEqual(out.logo_password, "local-secret")

    async def test_fetches_when_password_missing(self) -> None:
        conn = SimpleNamespace(
            tenant_code="IPEK",
            logo_username="",
            logo_password="",
            firm_no="",
            period="",
            logo_rest_base_url="",
        )
        settings = SimpleNamespace(
            tenant_code="IPEK",
            merkez_bridge_url="https://retailex.app",
            merkez_register_token="token",
        )
        secrets = MerkezLogoSecrets(
            code="ipek", logo_username="ADMIN", logo_password="from-merkez"
        )
        with patch(
            "app.merkez_logo.fetch_merkez_logo_secrets",
            new_callable=AsyncMock,
            return_value=secrets,
        ):
            out = await hydrate_conn_logo_from_merkez(settings, conn)
        self.assertEqual(out.logo_username, "ADMIN")
        self.assertEqual(out.logo_password, "from-merkez")


if __name__ == "__main__":
    unittest.main()
