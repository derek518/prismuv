from __future__ import annotations

import asyncio
import logging
from typing import Any

from prismuv_api.db import PrismRepository

logger = logging.getLogger(__name__)


class EventBatcher:
    """Async in-memory ring-buffer batcher flushing hits every 2s or 200 items."""

    def __init__(self, repo: PrismRepository, max_batch: int = 200, flush_interval_sec: float = 2.0) -> None:
        self.repo = repo
        self.max_batch = max_batch
        self.flush_interval_sec = flush_interval_sec
        self._buffer: list[dict[str, Any]] = []
        self._lock = asyncio.Lock()
        self._task: asyncio.Task[None] | None = None
        self._stopped = False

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
            return len(batch)
        except Exception:
            logger.exception("Failed to flush event batch of size %s", len(batch))
            return 0

    async def _loop(self) -> None:
        while not self._stopped:
            await asyncio.sleep(self.flush_interval_sec)
            await self.flush()
