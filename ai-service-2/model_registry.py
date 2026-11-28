"""
THE ONLY FILE YOU EDIT TO ADD A NEW DETECTION CAPABILITY.

1. Drop the trained weights into  Approach_two/models/
2. Add one ModelSpec below.
3. Restart the service. It is picked up by the parallel pipeline automatically.

Set enabled=False to switch a model off without deleting it.
"""
from app.detectors.base import ModelSpec

# Department names must match shared/departments.json used by the backend.
ROADS = "Roads & Infrastructure"
WATER = "Water Supply & Drainage"
SANITATION = "Sanitation & Solid Waste Management"

MODEL_SPECS: list[ModelSpec] = [
    ModelSpec(
        name="pothole",
        weights="pothole.pt",
        issue_type="Pothole",
        department=ROADS,
        conf=0.50,          # F1 is flat 0.3-0.65; 0.50 favours precision at ~no F1 cost
        review_conf=0.70,   # precision ~0.93 here
    ),
    ModelSpec(
        name="garbage",
        weights="garbage.pt",
        issue_type="Garbage",
        department=SANITATION,
        conf=0.40,          # F1 peak (0.82 at 0.39); recall falls fast above this
        review_conf=0.60,   # precision ~0.95 here
    ),
    ModelSpec(
        name="water_logging",
        weights="water_logging.pt",
        issue_type="Waterlogging",
        department=WATER,
        conf=0.50,          # F1 plateau starts ~0.45 (peak 0.89 at 0.74); lower keeps recall
        review_conf=0.75,   # precision ~0.95 here
    ),
    # Example of a future addition (non-YOLO frameworks: set detector="package.module.ClassName"):
    # ModelSpec(name="streetlight", weights="streetlight.pt", issue_type="Broken Streetlight",
    #           department=ROADS, conf=0.35, review_conf=0.55),
]