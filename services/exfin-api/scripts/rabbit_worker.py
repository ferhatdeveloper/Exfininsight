#!/usr/bin/env python3
"""
RabbitMQ report job consumer stub.

Ayrı süreçte çalıştırın (API ile aynı ağ / aynı RABBITMQ_URL):

  cd services/exfin-api
  # .env içinde RABBITMQ_URL=amqp://guest:guest@127.0.0.1:5672/
  python scripts/rabbit_worker.py
  # veya frozen:
  ExfinApi.exe --worker

İskelet: mesajı loglar ve ACK eder. Gerçek MSSQL rapor koşusu buraya bağlanır.
Realtime (SSE) ve Redis cache bu worker’a bağlı değildir.
"""

from __future__ import annotations

import sys
from pathlib import Path

# scripts/ → package root
_ROOT = Path(__file__).resolve().parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from app.worker_main import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
