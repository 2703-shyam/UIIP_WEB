"""Ultralytics YOLO plugin. Handles every YOLOv8-style .pt file in models/."""
from __future__ import annotations

import numpy as np

from .base import BaseDetector, SharedImage


class YoloDetector(BaseDetector):
    def load(self) -> None:
        from ultralytics import YOLO  # imported lazily so other plugins don't need it
        self.model = YOLO(str(self.weights_path))
        self.loaded = True

    @property
    def classes(self) -> list[str]:
        return list(self.model.names.values()) if self.loaded else []

    def warmup(self) -> None:
        dummy = np.zeros((self.spec.imgsz, self.spec.imgsz, 3), dtype=np.uint8)
        self.model.predict(dummy, imgsz=self.spec.imgsz, conf=self.spec.conf, verbose=False)

    def predict(self, image: SharedImage) -> list[dict]:
        result = self.model.predict(
            image.bgr,
            imgsz=self.spec.imgsz,
            conf=self.spec.conf,
            iou=self.spec.iou,
            verbose=False,
        )[0]
        out = []
        for box in result.boxes:
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            out.append({
                "class_name": result.names[int(box.cls[0])],
                "confidence": float(box.conf[0]),
                "bbox": {"x1": x1, "y1": y1, "x2": x2, "y2": y2},
            })
        return out