from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

from prismuv_api.db import PrismRepository

logger = logging.getLogger(__name__)


class EventBatcher:
    """Async in-memory ring-buffer batcher flushing hits every 2s or 200 items with retry requeue."""

    def __init__(
        self,
        repo: PrismRepository,
        max_batch: int = 200,
        flush_interval_sec: float = 2.0,
        max_buffer: int = 5000,
    ) -> None:
        self.repo = repo
        self.max_batch = max_batch
        self.flush_interval_sec = flush_interval_sec
        self.max_buffer = max(max_batch, max_buffer)
        self._buffer: list[dict[str, Any]] = []
        self._lock = asyncio.Lock()
        self._task: asyncio.Task[None] | None = None
        self._stopped = False
        self.flush_failures = 0
        self.consecutive_failures = 0
        self.dropped_events = 0
        self.flushed_events = 0
        self.last_flush_error: str | None = None
        self.last_flush_ok_at: float | None = None

    def start(self) -> None:
        self._stopped = False
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self._stopped = True
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        await self.flush()

    async def enqueue(self, item: dict[str, Any]) -> None:
        should_flush = False
        async with self._lock:
            if len(self._buffer) >= self.max_buffer:
                # Preserve newest events within memory cap rather than crashing OOM
                self._buffer.pop(0)
                self.dropped_events += 1
            self._buffer.append(item)
            if len(self._buffer) >= self.max_batch:
                should_flush = True
        if should_flush:
            await self.flush()

    async def flush(self) -> int:
        async with self._lock:
            if not self._buffer:
                return 0
            batch = self._buffer[:]
            self._buffer.clear()

        try:
            await asyncio.to_thread(self.repo.insert_event_batch, batch)
            self.flushed_events += len(batch)
            self.consecutive_failures = 0
            self.last_flush_error = None
            self.last_flush_ok_at = time.time()
            return len(batch)
        except Exception as exc:
            self.flush_failures += 1
            self.consecutive_failures += 1
            self.last_flush_error = str(exc)[:200]
            logger.exception("Failed to flush event batch of size %s; re-queueing for retry", len(batch))
            async with self._lock:
                combined = batch + self._buffer
                if len(combined) > self.max_buffer:
                    overflow = len(combined) - self.max_buffer
                    self.dropped_events += overflow
                    combined = combined[overflow:]
                self._buffer = combined
            return 0

    def stats(self) -> dict[str, Any]:
        return {
            "pending": len(self._buffer),
            "flushed_events": self.flushed_events,
            "flush_failures": self.flush_failures,
            "consecutive_failures": self.consecutive_failures,
            "dropped_events": self.dropped_events,
            "last_flush_error": self.last_flush_error,
            "last_flush_ok_at": self.last_flush_ok_at,
        }

    async def _loop(self) -> None:
        while not self._stopped:
            await asyncio.sleep(self.flush_interval_sec)
            await self.flush()
