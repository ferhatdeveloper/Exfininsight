"""
Opsiyonel RabbitMQ (RABBITMQ_URL) — ağır rapor job kuyruğu.

Redis gibi: URL yoksa veya bağlantı kurulamazsa graceful disable.
Realtime (SSE) ve sorgu cache (Redis/TTL) bundan bağımsız kalır.
"""

from __future__ import annotations

import json
import logging
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Optional

from app.config import Settings, get_settings

logger = logging.getLogger(__name__)

DEFAULT_REPORT_QUEUE = "exfin.report.jobs"


class RabbitMQClient:
    """pika tabanlı sync publish + health; URL boşsa no-op."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self.settings = settings or get_settings()
        self._url = (getattr(self.settings, "rabbitmq_url", "") or "").strip()
        self._queue = (
            (getattr(self.settings, "rabbitmq_report_queue", "") or "").strip()
            or DEFAULT_REPORT_QUEUE
        )
        self._lock = threading.Lock()
        self._last_error: str = ""
        self._last_ok_at: Optional[str] = None
        self._last_reachable: Optional[bool] = None
        self._last_ping_mono: float = 0.0
        self._ping_ttl_sec: float = 30.0
        self._publish_ok = 0
        self._publish_fail = 0

    @property
    def configured(self) -> bool:
        return bool(self._url)

    @property
    def enabled(self) -> bool:
        """URL var ve son bilinen durum erişilebilir ise True."""
        if not self.configured:
            return False
        if self._last_reachable is None:
            return not self._last_error
        return bool(self._last_reachable)

    def _open(self):
        import pika  # type: ignore

        params = pika.URLParameters(self._url)
        # Kısa timeout — API health’i bloke etmesin
        params.socket_timeout = 3
        params.blocked_connection_timeout = 3
        conn = pika.BlockingConnection(params)
        ch = conn.channel()
        ch.queue_declare(queue=self._queue, durable=True)
        return conn, ch

    def ping(self, *, force: bool = False) -> bool:
        """Bağlantı + queue declare. Sonuç ~30s önbelleklenir (force=True bypass)."""
        import time

        if not self._url:
            self._last_error = ""
            self._last_reachable = False
            return False
        now = time.monotonic()
        if (
            not force
            and self._last_reachable is not None
            and (now - self._last_ping_mono) < self._ping_ttl_sec
        ):
            return bool(self._last_reachable)
        try:
            conn, _ch = self._open()
            try:
                conn.close()
            except Exception:  # noqa: BLE001
                pass
            self._last_error = ""
            self._last_ok_at = datetime.now(timezone.utc).isoformat()
            self._last_reachable = True
            self._last_ping_mono = now
            return True
        except Exception as e:  # noqa: BLE001
            self._last_error = str(e)
            self._last_reachable = False
            self._last_ping_mono = now
            logger.warning("RabbitMQ unavailable (%s) — jobs disabled", e)
            return False

    def status(self, *, live_check: bool = True) -> dict[str, Any]:
        configured = self.configured
        reachable = False
        if configured and live_check:
            reachable = self.ping()
        elif configured:
            reachable = bool(self._last_reachable) if self._last_reachable is not None else False
        return {
            "configured": configured,
            "enabled": bool(configured and reachable),
            "reachable": reachable,
            "url_host": self._url.split("@")[-1] if configured else "",
            "report_queue": self._queue,
            "last_ok_at": self._last_ok_at,
            "last_error": self._last_error or None,
            "publish_ok": self._publish_ok,
            "publish_fail": self._publish_fail,
            "note": (
                "Opsiyonel ağır rapor kuyruğu. "
                "Realtime = SSE + Redis cache; RabbitMQ zorunlu değil."
                if not configured
                else (
                    "connected"
                    if reachable
                    else "configured but unreachable — enqueue returns queued=false"
                )
            ),
        }

    def publish_json(
        self,
        body: dict[str, Any],
        *,
        queue: Optional[str] = None,
        persistent: bool = True,
    ) -> bool:
        """Mesaj yayınla. Kapalı / hata → False (exception fırlatmaz)."""
        if not self._url:
            return False
        q = (queue or self._queue).strip() or self._queue
        with self._lock:
            try:
                import pika  # type: ignore

                conn, ch = self._open()
                try:
                    props = pika.BasicProperties(
                        content_type="application/json",
                        delivery_mode=2 if persistent else 1,
                        message_id=str(body.get("job_id") or uuid.uuid4()),
                    )
                    ch.basic_publish(
                        exchange="",
                        routing_key=q,
                        body=json.dumps(body, ensure_ascii=False, default=str).encode("utf-8"),
                        properties=props,
                    )
                finally:
                    try:
                        conn.close()
                    except Exception:  # noqa: BLE001
                        pass
                self._last_error = ""
                self._last_ok_at = datetime.now(timezone.utc).isoformat()
                self._last_reachable = True
                self._publish_ok += 1
                return True
            except Exception as e:  # noqa: BLE001
                self._last_error = str(e)
                self._last_reachable = False
                self._publish_fail += 1
                logger.warning("RabbitMQ publish failed: %s", e)
                return False

    def enqueue_object_write(
        self,
        *,
        body: dict[str, Any],
        tenant_code: str = "",
        firm_no: str = "",
        period: str = "",
        queue: Optional[str] = None,
    ) -> dict[str, Any]:
        """Object yazma işi (MSSQL okuma sonrası). Opsiyonel; RABBITMQ_URL yoksa queued=false."""
        job_id = str(uuid.uuid4())
        q = (queue or "").strip() or (
            getattr(self.settings, "logo_object_write_queue", "") or ""
        ).strip() or "exfin.object.writes"
        payload: dict[str, Any] = {
            "job_id": job_id,
            "type": "object_write",
            "tenant_code": (tenant_code or "").strip(),
            "firm_no": (firm_no or "").strip(),
            "period": (period or "").strip(),
            "body": body,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        if not self._url:
            return {
                "job_id": job_id,
                "queued": False,
                "rabbitmq": "disabled",
                "queue": q,
                "message": "RABBITMQ_URL boş — Object yazma kuyruğa alınmadı",
                "payload": payload,
            }
        ok = self.publish_json(payload, queue=q)
        return {
            "job_id": job_id,
            "queued": ok,
            "rabbitmq": "enabled" if ok else "unreachable",
            "queue": q,
            "message": (
                "Object yazma kuyruğa alındı"
                if ok
                else "RabbitMQ’ya yazılamadı — senkron yazmayı deneyin"
            ),
            "payload": payload,
        }

    def enqueue_report_job(
        self,
        *,
        query_id: str,
        tenant_code: str = "",
        firm_no: str = "",
        period: str = "",
        params: Optional[dict[str, Any]] = None,
        extra: Optional[dict[str, Any]] = None,
    ) -> dict[str, Any]:
        """Ağır rapor işi kuyruğa koy. job_id her zaman üretilir; queued=False olabilir."""
        job_id = str(uuid.uuid4())
        payload: dict[str, Any] = {
            "job_id": job_id,
            "type": "report_run",
            "query_id": query_id,
            "tenant_code": (tenant_code or "").strip(),
            "firm_no": (firm_no or "").strip(),
            "period": (period or "").strip(),
            "params": params or {},
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        if extra:
            payload["extra"] = extra

        if not self._url:
            return {
                "job_id": job_id,
                "queued": False,
                "rabbitmq": "disabled",
                "queue": self._queue,
                "message": "RABBITMQ_URL boş — job kuyruğa alınmadı (graceful disable)",
                "payload": payload,
            }

        ok = self.publish_json(payload)
        return {
            "job_id": job_id,
            "queued": ok,
            "rabbitmq": "enabled" if ok else "unreachable",
            "queue": self._queue,
            "message": (
                "Job kuyruğa alındı"
                if ok
                else "RabbitMQ’ya yazılamadı — iş senkron yol veya yeniden dene"
            ),
            "payload": payload,
        }

    def consume_forever(
        self,
        handler: Callable[[dict[str, Any]], None],
        *,
        queue: Optional[str] = None,
        prefetch: int = 1,
    ) -> None:
        """
        Basit blocking consumer (worker stub).
        API sürecinde çağırma — ayrı süreç: scripts/rabbit_worker.py
        """
        if not self._url:
            raise RuntimeError("RABBITMQ_URL boş — consumer başlatılamaz")

        import pika  # type: ignore

        q = (queue or self._queue).strip() or self._queue
        params = pika.URLParameters(self._url)
        conn = pika.BlockingConnection(params)
        ch = conn.channel()
        ch.queue_declare(queue=q, durable=True)
        ch.basic_qos(prefetch_count=max(1, int(prefetch)))

        def _on_message(channel, method, _properties, body: bytes) -> None:
            try:
                data = json.loads(body.decode("utf-8") or "{}")
                if not isinstance(data, dict):
                    data = {"raw": data}
                handler(data)
                channel.basic_ack(delivery_tag=method.delivery_tag)
            except Exception as e:  # noqa: BLE001
                logger.exception("RabbitMQ consumer handler error: %s", e)
                # stub: requeue etme — poison loop önle
                channel.basic_nack(delivery_tag=method.delivery_tag, requeue=False)

        ch.basic_consume(queue=q, on_message_callback=_on_message)
        logger.info("RabbitMQ consumer listening queue=%s", q)
        try:
            ch.start_consuming()
        finally:
            try:
                conn.close()
            except Exception:  # noqa: BLE001
                pass


_client: Optional[RabbitMQClient] = None
_client_lock = threading.Lock()


def get_rabbitmq_client() -> RabbitMQClient:
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                _client = RabbitMQClient()
    return _client


def reset_rabbitmq_client() -> None:
    """Test / setup sonrası singleton sıfırla."""
    global _client
    with _client_lock:
        _client = None
