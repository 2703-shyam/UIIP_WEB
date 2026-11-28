from __future__ import annotations

import io
import logging
from contextlib import asynccontextmanager

import numpy as np
from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from PIL import Image, ImageOps, UnidentifiedImageError

from .config import ALLOWED_CONTENT_TYPES, MAX_UPLOAD_BYTES
from .detectors.base import SharedImage
from .engine import InferenceEngine
from .registry import build_detectors

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    detectors, failures = build_detectors()
    app.state.engine = InferenceEngine(detectors, failures)
    yield
    app.state.engine.shutdown()


app = FastAPI(title="UIIP Multi-Model Detection Service", version="2.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": message})


@app.get("/health")
async def health():
    engine: InferenceEngine = app.state.engine
    loaded = [
        {"name": d.spec.name, "issue_type": d.spec.issue_type, "weights": d.spec.weights, "classes": d.classes}
        for d in engine.detectors
    ]
    ok = len(loaded) > 0
    return JSONResponse(
        status_code=200 if ok else 503,
        content={
            "status": "ok" if ok else "degraded",
            "models_loaded": loaded,
            "models_failed": engine.load_failures,
            # keys the existing frontend aiService.checkHealth() reads
            "model_loaded": ok,
            "model_name": ", ".join(m["name"] for m in loaded),
            "classes": [m["issue_type"] for m in loaded],
        },
    )


@app.post("/detect")
@app.post("/classify")   # alias so the current frontend keeps working unchanged
async def detect(image: UploadFile = File(...)):
    engine: InferenceEngine = app.state.engine
    if not engine.detectors:
        return _error(503, "No detection models are loaded")
    if image.content_type not in ALLOWED_CONTENT_TYPES:
        return _error(415, f"Unsupported file type: {image.content_type}")

    data = await image.read()
    if len(data) > MAX_UPLOAD_BYTES:
        return _error(413, "Image exceeds the 10 MB limit")
    try:
        pil = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGB")
    except (UnidentifiedImageError, OSError):
        return _error(400, "Could not decode the uploaded image")

    shared = SharedImage(rgb=np.asarray(pil), width=pil.width, height=pil.height)
    return await engine.run(shared)