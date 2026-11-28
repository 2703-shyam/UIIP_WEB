"""Builds detector instances from model_registry.MODEL_SPECS."""
from __future__ import annotations

import importlib
import logging

from model_registry import MODEL_SPECS

from .config import MODELS_DIR
from .detectors.base import BaseDetector, ModelSpec

log = logging.getLogger("registry")


def _import_class(dotted: str):
    module, _, cls = dotted.rpartition(".")
    return getattr(importlib.import_module(module), cls)


def build_detectors(specs: list[ModelSpec] = MODEL_SPECS) -> tuple[list[BaseDetector], dict[str, str]]:
    """Returns (loaded detectors, {model_name: reason} for those that failed to load)."""
    names = [s.name for s in specs]
    if len(names) != len(set(names)):
        raise ValueError("Duplicate model names in model_registry.MODEL_SPECS")

    detectors, failures = [], {}
    for spec in specs:
        if not spec.enabled:
            continue
        path = MODELS_DIR / spec.weights
        try:
            if not path.exists():
                raise FileNotFoundError(f"weights not found: {path}")
            det = _import_class(spec.detector)(spec, path)
            det.load()
            det.warmup()
            detectors.append(det)
            log.info("Loaded model '%s' (%s) classes=%s", spec.name, spec.weights, det.classes)
        except Exception as exc:  # noqa: BLE001
            failures[spec.name] = f"{type(exc).__name__}: {exc}"
            log.error("Failed to load model '%s': %s", spec.name, exc)
    return detectors, failures