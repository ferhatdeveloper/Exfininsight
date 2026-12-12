"""Eşzamanlılık sınırlayıcı."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator


class ConcurrentLimiter:
    def __init__(self, max_concurrent: int = 3) -> None:
        self.max_concurrent = max(1, int(max_concurrent))
        self._sem = asyncio.Semaphore(self.max_concurrent)
        self.in_flight = 0
        self.total = 0
        self.errors = 0

    @asynccontextmanager
    async def slot(self) -> AsyncIterator[None]:
        async with self._sem:
            self.in_flight += 1
            self.total += 1
            try:
                yield
            except Exception:
                self.errors += 1
                raise
            finally:
                self.in_flight -= 1

    def stats(self) -> dict[str, Any]:
        return {
            "max_concurrent": self.max_concurrent,
            "in_flight": self.in_flight,
            "total": self.total,
            "errors": self.errors,
        }
