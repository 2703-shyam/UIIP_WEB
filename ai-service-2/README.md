# AI Service 2

FastAPI inference API for the project's three trained YOLO models: pothole, garbage, and waterlogging. The trained weights are included in `models/`, so you can run inference without training them again.

## Requirements

- Python 3.10 or newer
- Git LFS is not required for the current model files (each is about 22 MB)
- CPU works; a CUDA-enabled PyTorch install and compatible NVIDIA driver can speed up inference

## Run locally

From the repository root, clone the repository and enter this service directory:

```bash
cd ai-service-2
python -m venv .venv
```

Activate the environment:

```powershell
# Windows PowerShell
.venv\Scripts\Activate.ps1
```

```bash
# macOS / Linux
source .venv/bin/activate
```

Install dependencies and start the API:

```bash
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

The first install downloads PyTorch and Ultralytics dependencies and may take a while. To use an NVIDIA GPU, install the PyTorch build matching your CUDA setup by following the [official PyTorch install selector](https://pytorch.org/get-started/locally/) before installing the remaining requirements. The requirements file's plain `torch`/`torchvision` entries also work for CPU installs.

On startup the API loads the three `.pt` weights referenced by `model_registry.py` from `models/`. Keep these filenames in place:

```text
models/pothole.pt
models/garbage.pt
models/water_logging.pt
```

## Check and try the API

- Health and loaded model status: <http://localhost:8000/health>
- Interactive API docs: <http://localhost:8000/docs>
- Detection endpoint: `POST http://localhost:8000/detect` (multipart form field `image`)
- `/classify` is an alias for `/detect` for the existing frontend.

Example with curl:

```bash
curl -X POST "http://localhost:8000/detect" -F "image=@path/to/photo.jpg"
```

Supported uploads are JPEG, PNG, WebP, and BMP, up to 10 MB. The health response lists any models that failed to load; all three should appear in `models_loaded` for a complete setup.

## Training (optional)

Training is not needed to run the API. Dataset files and training outputs are excluded from Git. If you have the datasets configured locally, `train.py` can train models; its defaults train all three:

```bash
python train.py --dataset all
```

See `python train.py --help` for dataset selection, epochs, image size, device, and resume options. The API uses the checked-in weights in `models/`; training run outputs under `trianed_models/` do not replace them automatically.
