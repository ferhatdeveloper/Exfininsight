#!/usr/bin/env python3
"""
RabbitMQ report job consumer stub.

Ayrı süreçte çalıştırın (API ile aynı ağ / aynı RABBITMQ_URL):

  cd services/exfin-api
  # .env içinde RABBITMQ_URL=amqp://guest:guest@127.0.0.1:5672/
  python scripts/rabbit_worker.py

İskelet: mesajı loglar ve ACK eder. Gerçek MSSQL rapor koşusu buraya bağlanır.
Realtime (SSE) ve Redis cache bu worker’a bağlı değildir.
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

# scripts/ → package root
_ROOT = Path(__file__).resolve().parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from app.config import get_settings  # noqa: E402
from app.logging_config import setup_logging  # noqa: E402
from app.rabbitmq import get_rabbitmq_client  # noqa: E402

logger = logging.getLogger("exfin.rabbit_worker")


def handle_job(payload: dict) -> None:
    """Stub handler — ileride query_id + MSSQL run bağlanacak."""
    job_id = payload.get("job_id")
    qid = payload.get("query_id")
    tenant = payload.get("tenant_code") or "-"
    logger.info(
        "report job received job_id=%s query_id=%s tenant=%s firm=%s period=%s",
        job_id,
        qid,
        tenant,
        payload.get("firm_no") or "-",
        payload.get("period") or "-",
    )
    # TODO: CatalogService + MssqlClient ile senkron run; sonuç SSE query_ready veya storage
    logger.info("report job stub done job_id=%s (no-op)", job_id)


def main() -> int:
    settings = get_settings()
    setup_logging(settings.log_level)
    client = get_rabbitmq_client()
    if not client.configured:
        logger.error("RABBITMQ_URL boş — worker çıkıyor (graceful; API çalışmaya devam eder)")
        return 1
    st = client.status(live_check=True)
    if not st.get("reachable"):
        logger.error("RabbitMQ erişilemiyor: %s", st.get("last_error"))
        return 2
    logger.info(
        "worker start queue=%s host=%s",
        st.get("report_queue"),
        st.get("url_host"),
    )
    try:
        client.consume_forever(handle_job)
    except KeyboardInterrupt:
        logger.info("worker stopped (KeyboardInterrupt)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
