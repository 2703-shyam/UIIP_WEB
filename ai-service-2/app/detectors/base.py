"""Plugin contract. Every detector, whatever its framework, implements BaseDetector."""
from __future__ import annotations

import threading
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Optional

import numpy as np


@dataclass(frozen=True)
class ModelSpec:
    """Declarative description of one detection model (see model_registry.py)."""
    name: str                       # unique id, e.g. "pothole"
    weights: str                    # file name inside models/
    issue_type: str                 # label reported to clients, e.g. "Pothole"
    department: str                 # routing target
    detector: str = "app.detectors.yolo.YoloDetector"   # dotted path to a BaseDetector subclass
    conf: float = 0.25              # minimum confidence for a box to be reported
    review_conf: Optional[float] = None   # top detection below this -> manual review (None = global default)
    iou: float = 0.45
    imgsz: int = 640
    enabled: bool = True
    class_map: dict[str, str] = field(default_factory=dict)   # raw class name -> reported label
    priority_bands: Optional[tuple] = None
    extra: dict[str, Any] = field(default_factory=dict)       # detector-specific options


@dataclass
class SharedImage:
    """Decoded once per request and shared read-only by all detectors."""
    rgb: np.ndarray                 # H x W x 3, uint8
    width: int
    height: int

    @property
    def bgr(self) -> np.ndarray:
        # Ultralytics treats raw numpy arrays as BGR (OpenCV convention).
        return np.ascontiguousarray(self.rgb[:, :, ::-1])


@dataclass
class ModelResult:
    model: str
    issue_type: str
    department: str
    status: str                     # "ok" | "error"
    inference_time_ms: float
    detections: list[dict] = field(default_factory=list)
    error: Optional[str] = None
    review_conf: Optional[float] = None
    priority_bands: Optional[tuple] = None


class BaseDetector(ABC):
    def __init__(self, spec: ModelSpec, weights_path):
        self.spec = spec
        self.weights_path = weights_path
        self.loaded = False
        self._lock = threading.Lock()   # one inference at a time per model instance

    @abstractmethod
    def load(self) -> None:
        """Load weights into memory and set self.loaded = True."""

    @abstractmethod
    def predict(self, image: SharedImage) -> list[dict]:
        """Return detections as dicts:
        {class_name, confidence, bbox:{x1,y1,x2,y2} (pixels)}"""

    @property
    def classes(self) -> list[str]:
        return []

    def warmup(self) -> None:
        pass

    def detect(self, image: SharedImage) -> ModelResult:
        """Runs in a worker thread. Never raises: one broken model must not sink the request."""
        start = time.perf_counter()
        try:
            with self._lock:
                raw = self.predict(image)
            detections = [self._finalize(d, image) for d in raw]
            status, error = "ok", None
        except Exception as exc:  # noqa: BLE001
            detections, status, error = [], "error", f"{type(exc).__name__}: {exc}"
        return ModelResult(
            model=self.spec.name,
            issue_type=self.spec.issue_type,
            department=self.spec.department,
            status=status,
            inference_time_ms=round((time.perf_counter() - start) * 1000, 1),
            detections=detections,
            error=error,
            review_conf=self.spec.review_conf,
            priority_bands=self.spec.priority_bands,
        )

    def _finalize(self, det: dict, image: SharedImage) -> dict:
        b = det["bbox"]
        w, h = image.width, image.height
        label = self.spec.class_map.get(det["class_name"], det["class_name"])
        return {
            "model": self.spec.name,
            "issue_type": self.spec.issue_type,
            "department": self.spec.department,
            "class_name": label,
            "confidence": round(float(det["confidence"]), 4),
            "bbox": {k: round(float(v), 1) for k, v in b.items()},
            "bbox_normalized": {
                "x1": round(b["x1"] / w, 5), "y1": round(b["y1"] / h, 5),
                "x2": round(b["x2"] / w, 5), "y2": round(b["y2"] / h, 5),
            },
        }