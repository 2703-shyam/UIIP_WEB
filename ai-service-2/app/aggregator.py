"""Merges per-model results into one response. Knows nothing about specific models."""
from __future__ import annotations

from .config import DEFAULT_PRIORITY_BANDS, REVIEW_THRESHOLD
from .detectors.base import ModelResult, SharedImage


def _priority(confidence: float, bands=DEFAULT_PRIORITY_BANDS) -> str:
    for floor, label in bands:
        if confidence >= floor:
            return label
    return "Low"


def aggregate(results: list[ModelResult], image: SharedImage, total_ms: float,
              load_failures: dict[str, str]) -> dict:
    all_dets = sorted(
        (d for r in results for d in r.detections),
        key=lambda d: d["confidence"], reverse=True,
    )

    # Best detection per model = one "issue found" per capability that fired.
    issues = []
    for r in results:
        if r.detections:
            best = max(r.detections, key=lambda d: d["confidence"])
            review_conf = r.review_conf if r.review_conf is not None else REVIEW_THRESHOLD
            issues.append({
                "model": r.model,
                "issue_type": r.issue_type,
                "department": r.department,
                "confidence": best["confidence"],
                "priority": _priority(best["confidence"], r.priority_bands or DEFAULT_PRIORITY_BANDS),
                "review_conf": review_conf,
                # Confidence relative to this model's own review threshold. Raw scores from
                # different models aren't comparable, so issues are ranked on this instead.
                "score": round(best["confidence"] / review_conf, 3),
                "detection_count": len(r.detections),
            })
    issues.sort(key=lambda i: i["score"], reverse=True)

    primary = issues[0] if issues else None
    if primary is None:
        needs_review, reason = True, "No issue found"
    elif primary["confidence"] < primary["review_conf"]:
        needs_review = True
        reason = f"Low confidence ({primary['confidence']:.2f} < {primary['review_conf']:.2f} for {primary['model']})"
    else:
        needs_review, reason = False, None

    errors = {r.model: r.error for r in results if r.status == "error"}
    errors.update(load_failures)

    return {
        "success": True,
        "image_size": {"width": image.width, "height": image.height},
        "inference_time_ms": total_ms,
        "models_run": [r.model for r in results],
        "models_failed": errors,

        # Unified view
        "issues": issues,                 # one entry per model that detected something
        "detections": all_dets,           # every box, tagged with the model that found it
        "per_model": [                    # raw per-model breakdown
            {
                "model": r.model, "issue_type": r.issue_type, "status": r.status,
                "inference_time_ms": r.inference_time_ms,
                "detection_count": len(r.detections), "error": r.error,
            } for r in results
        ],

        # Top-level summary (same field names the existing frontend aiService.js reads)
        "primary_class": primary["issue_type"] if primary else None,
        "confidence": primary["confidence"] if primary else None,
        "suggested_department": primary["department"] if primary else None,
        "priority": primary["priority"] if primary else None,
        "needs_manual_review": needs_review,
        "review_reason": reason,
        "threshold_used": primary["review_conf"] if primary else REVIEW_THRESHOLD,
    }