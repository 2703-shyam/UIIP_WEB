from __future__ import annotations

import argparse
import shutil
from pathlib import Path

from ultralytics import YOLO

ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "trianed_models"
RUN_NAMES = {"water": "water_logging", "pothole": "pothole", "garbage": "garbage"}
DATASETS = {
    "water": ROOT / "configs" / "water.yaml",
    "pothole": ROOT / "configs" / "pothole.yaml",
    "garbage": ROOT / "configs" / "garbage.yaml",
}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train independent YOLO detection models.")
    parser.add_argument("--dataset", choices=["water", "pothole", "garbage", "all"], default="all")
    parser.add_argument("--epochs", type=int, default=100)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=-1, help="Use -1 for Ultralytics automatic batch sizing.")
    parser.add_argument("--model", default="yolov8s.pt", help="YOLO checkpoint/model name, e.g. yolov8s.pt")
    parser.add_argument("--device", default="", help="Empty=auto, or 0 for first CUDA GPU, or cpu")
    parser.add_argument("--resume", action="store_true", help="Resume each selected dataset from its models/<name>/last.pt")
    return parser.parse_args()


def train_one(name: str, args: argparse.Namespace) -> None:
    data = DATASETS[name]
    if not data.is_file():
        raise FileNotFoundError(f"Dataset config not found: {data}")
    run_name = RUN_NAMES[name]
    run_dir = MODELS / run_name
    last = run_dir / "last.pt"

    if args.resume:
        if not last.is_file():
            raise FileNotFoundError(f"Cannot resume {name}: checkpoint not found: {last}")
        model = YOLO(str(last))
        results = model.train(resume=True, device=args.device or None, workers=4)
    else:
        model = YOLO(args.model)
        results = model.train(
            data=str(data), epochs=args.epochs, imgsz=args.imgsz, batch=args.batch,
            patience=20, workers=4, device=args.device or None,
            project=str(MODELS), name=run_name, exist_ok=True,
        )

    best = run_dir / "weights" / "best.pt"
    if best.is_file():
        shutil.copy2(best, run_dir / "best.pt")
    else:
        print(f"Warning: best checkpoint not found at {best}")
    last_checkpoint = run_dir / "weights" / "last.pt"
    if last_checkpoint.is_file():
        shutil.copy2(last_checkpoint, run_dir / "last.pt")
    else:
        print(f"Warning: last checkpoint not found at {last_checkpoint}")

    metrics = getattr(results, "results_dict", {}) or {}
    map50 = metrics.get("metrics/mAP50(B)", metrics.get("metrics/mAP50"))
    map5095 = metrics.get("metrics/mAP50-95(B)", metrics.get("metrics/mAP50-95"))
    if map50 is not None:
        print(f"{name}: mAP50={map50:.4f}, mAP50-95={map5095:.4f}" if map5095 is not None else f"{name}: mAP50={map50:.4f}")
    else:
        print(f"{name}: training finished; metrics: {metrics}")
    print(f"Run artifacts: {run_dir}")


def main() -> None:
    args = parse_args()
    selected = DATASETS.keys() if args.dataset == "all" else [args.dataset]
    for name in selected:
        print(f"\n=== {'Resuming' if args.resume else 'Training'} {name} ===")
        train_one(name, args)


if __name__ == "__main__":
    main()
