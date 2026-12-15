"""
Query result cache — Redis (REDIS_URL) veya bellek TTL.

Redis varsa birincil; yoksa süreç içi TtlCache.
RabbitMQ (RABBITMQ_URL) ayrı kanal: opsiyonel ağır rapor job; bu cache / SSE’yi değiştirmez.
"""

from __future__ import annotations

import hashlib
import json
import logging
import time
from threading import Lock
from typing import Any, Callable, Optional, Union

logger = logging.getLogger(__name__)


class TtlCache:
    """Süreç içi TTL bellek önbelleği."""

    def __init__(self, ttl_sec: int = 300) -> None:
        self.ttl_sec = max(0, int(ttl_sec))
        self._store: dict[str, tuple[float, Any]] = {}
        self._lock = Lock()
        self.hits = 0
        self.misses = 0

    def make_key(self, *parts: Any) -> str:
        raw = json.dumps(parts, sort_keys=True, default=str)
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def get(self, key: str) -> Optional[Any]:
        if self.ttl_sec <= 0:
            self.misses += 1
            return None
        with self._lock:
            item = self._store.get(key)
            if not item:
                self.misses += 1
                return None
            expires, value = item
            if time.time() > expires:
                self._store.pop(key, None)
                self.misses += 1
                return None
            self.hits += 1
            return value

    def set(self, key: str, value: Any) -> None:
        if self.ttl_sec <= 0:
            return
        with self._lock:
            self._store[key] = (time.time() + self.ttl_sec, value)

    def delete(self, key: str) -> bool:
        with self._lock:
            return self._store.pop(key, None) is not None

    def invalidate_prefix(self, prefix: str) -> int:
        if not prefix:
            return 0
        with self._lock:
            keys = [k for k in self._store if k.startswith(prefix)]
            for k in keys:
                self._store.pop(k, None)
            return len(keys)

    def invalidate_where(self, predicate: Callable[[str], bool]) -> int:
        with self._lock:
            keys = [k for k in self._store if predicate(k)]
            for k in keys:
                self._store.pop(k, None)
            return len(keys)

    def clear(self) -> int:
        with self._lock:
            n = len(self._store)
            self._store.clear()
            return n

    def stats(self) -> dict[str, Any]:
        with self._lock:
            return {
                "backend": "memory",
                "entries": len(self._store),
                "ttl_sec": self.ttl_sec,
                "hits": self.hits,
                "misses": self.misses,
            }


class RedisTtlCache:
    """Redis TTL — redis paketi + REDIS_URL."""

    def __init__(self, redis_url: str, ttl_sec: int = 300, *, key_prefix: str = "exfin:q:") -> None:
        import redis  # type: ignore

        self.ttl_sec = max(0, int(ttl_sec))
        self.key_prefix = key_prefix
        self._r = redis.Redis.from_url(redis_url, decode_responses=True)
        self.hits = 0
        self.misses = 0
        self._r.ping()
        logger.info("Redis query cache connected (%s)", redis_url.split("@")[-1])

    def _k(self, key: str) -> str:
        return f"{self.key_prefix}{key}"

    def make_key(self, *parts: Any) -> str:
        raw = json.dumps(parts, sort_keys=True, default=str)
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def get(self, key: str) -> Optional[Any]:
        if self.ttl_sec <= 0:
            self.misses += 1
            return None
        try:
            raw = self._r.get(self._k(key))
        except Exception as e:
            logger.warning("Redis get failed: %s", e)
            self.misses += 1
            return None
        if raw is None:
            self.misses += 1
            return None
        try:
            self.hits += 1
            return json.loads(raw)
        except json.JSONDecodeError:
            self.misses += 1
            return None

    def set(self, key: str, value: Any) -> None:
        if self.ttl_sec <= 0:
            return
        try:
            self._r.setex(self._k(key), self.ttl_sec, json.dumps(value, default=str))
        except Exception as e:
            logger.warning("Redis set failed: %s", e)

    def delete(self, key: str) -> bool:
        try:
            return bool(self._r.delete(self._k(key)))
        except Exception:
            return False

    def invalidate_prefix(self, prefix: str) -> int:
        if not prefix:
            return 0
        n = 0
        try:
            for k in self._r.scan_iter(match=self._k(prefix) + "*", count=200):
                self._r.delete(k)
                n += 1
        except Exception as e:
            logger.warning("Redis invalidate_prefix failed: %s", e)
        return n

    def invalidate_where(self, predicate: Callable[[str], bool]) -> int:
        n = 0
        try:
            for k in self._r.scan_iter(match=self._k("*"), count=200):
                bare = str(k)[len(self.key_prefix) :] if str(k).startswith(self.key_prefix) else str(k)
                if predicate(bare):
                    self._r.delete(k)
                    n += 1
        except Exception as e:
            logger.warning("Redis invalidate_where failed: %s", e)
        return n

    def clear(self) -> int:
        n = 0
        try:
            for k in self._r.scan_iter(match=self._k("*"), count=200):
                self._r.delete(k)
                n += 1
        except Exception as e:
            logger.warning("Redis clear failed: %s", e)
        return n

    def stats(self) -> dict[str, Any]:
        return {
            "backend": "redis",
            "ttl_sec": self.ttl_sec,
            "hits": self.hits,
            "misses": self.misses,
            "key_prefix": self.key_prefix,
        }


def build_query_cache(ttl_sec: int, redis_url: str = "") -> Union[TtlCache, RedisTtlCache]:
    url = (redis_url or "").strip()
    if url:
        try:
            return RedisTtlCache(url, ttl_sec=ttl_sec)
        except Exception as e:
            logger.warning("Redis unavailable (%s) — memory TTL fallback", e)
    return TtlCache(ttl_sec=ttl_sec)
