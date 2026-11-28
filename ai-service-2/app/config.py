"""Service-wide settings. Per-model settings live in model_registry.py."""
from pathlib import Path

# Approach_two/ (parent of the app/ package)
BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"

MAX_UPLOAD_BYTES = 10 * 1024 * 1024          # 10 MB
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp", "image/bmp"}

# Below this confidence the top detection is flagged for manual (master admin) review.
REVIEW_THRESHOLD = 0.6

# Default priority bands (confidence -> priority). A ModelSpec can override these.
DEFAULT_PRIORITY_BANDS = ((0.85, "High"), (0.70, "Medium"), (0.0, "Low"))