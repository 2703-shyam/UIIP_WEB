"""Runs one image through every registered detector concurrently."""
from __future__ import annotations

import asyncio
import time
from concurrent.futures import ThreadPoolExecutor

from .aggregator import aggregate
from .detectors.base import BaseDetector, ModelResult, SharedImage


class InferenceEngine:
    def __init__(self, detectors: list[BaseDetector], load_failures: dict[str, str]):
        self.detectors = detectors
        self.load_failures = load_failures
        # One worker per model so every model starts immediately. PyTorch releases the GIL
        # during inference, so the threads genuinely overlap.
        self._pool = ThreadPoolExecutor(max_workers=max(len(detectors), 1), thread_name_prefix="infer")

    async def run(self, image: SharedImage) -> dict:
        start = time.perf_counter()
        loop = asyncio.get_running_loop()
        results: list[ModelResult] = await asyncio.gather(
            *(loop.run_in_executor(self._pool, d.detect, image) for d in self.detectors)
        )
        total_ms = round((time.perf_counter() - start) * 1000, 1)
        return aggregate(results, image, total_ms, self.load_failures)

    def shutdown(self) -> None:
        self._pool.shutdown(wait=False)