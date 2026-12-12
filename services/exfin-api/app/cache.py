"""Basit TTL bellek önbelleği (query_result_cache)."""

from __future__ import annotations

import hashlib
import json
import time
from threading import Lock
from typing import Any, Callable, Optional


class TtlCache:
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
        """Anahtar önekiyle eşleşen girdileri sil (tenant/firm izolasyonu)."""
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
                "entries": len(self._store),
                "ttl_sec": self.ttl_sec,
                "hits": self.hits,
                "misses": self.misses,
            }
