# SIH Integrated CCTV ANPR

This package preserves the JSX frontend and original Track 3, Track 4, and Track 5 source files. The integration layer is `backend/app/main.py`; it reads Track 3 `final_results.json`, exposes the frontend API contract, and passes events through the original Track 5 analytics functions.

## Start

From this directory:

```powershell
.\start.bat
```

Or start each part manually:

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8204
```

```powershell
cd backend
python Track3/final_anpr.py
```

```powershell
cd backend/Track5
python track5_analytics.py ..\..\runs\final_anpr\final_results.json
```

```powershell
cd frontend
npm install
npm run dev
```

The integrated frontend API runs at `http://127.0.0.1:8204` and its WebSocket at `ws://127.0.0.1:8204/ws`. Track 4 traffic tiles remain available separately at `http://127.0.0.1:8000`. Uploading a video through the frontend runs Track 3, persists `backend/runs/final_anpr/final_results.json`, and makes recognized plate events available to Track 5 and the frontend routes. Only readable plates that pass the ANPR OCR validation are saved as detection events.

In Recorded Video Processing, assign each upload to its registered camera. Detection events use that camera's saved map coordinates; the location is not inferred from the video image. Add or correct camera positions on the Cameras page before processing if the map location is unknown or incorrect. License-plate OCR accepts standard Indian registrations, older single-letter series, and Bharat-series registrations, and can recover common OCR character confusions.

### Track 4 traffic-map development

From the repository root, start the existing root virtual environment and run:

```powershell
cd E:\SIH_Full_Integrated_Project
.\venv\Scripts\Activate.ps1
npm run dev
```

This starts Vite at `http://localhost:5173`, the integrated ANPR API at `http://127.0.0.1:8204`, and Track 4 at `http://127.0.0.1:8000` together. Vite is configured not to silently switch to another port if `5173` is occupied; stop the existing frontend process before restarting so the browser cannot keep showing an older dev server. The Track 4 launcher uses the active root virtual environment and loads `backend\Track4\.env`. Traffic tiles use `VITE_TRACK4_API_BASE_URL` when configured; otherwise they use `http://127.0.0.1:8000`.

The dashboard opens over Pune at road-level zoom so the live flow tiles are visible after a refresh. TomTom flow tiles can be valid but transparent at nationwide zoom levels.

## Faster GPU Processing

Track 3 automatically uses `cuda:0` when PyTorch has CUDA support. The current machine must use a CUDA-enabled PyTorch build; a `+cpu` build cannot use an NVIDIA GPU even when `nvidia-smi` detects it.

Install the CUDA build in the backend environment:

```powershell
python -m pip uninstall torch torchvision torchaudio -y
python -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128
python -c "import torch; print(torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU')"
```

For the RTX 2050, start with GPU inference and CPU OCR:

```powershell
$env:ANPR_DEVICE="cuda:0"
$env:ANPR_IMG_SIZE="960"
$env:ANPR_FRAME_STRIDE="1"
$env:ANPR_BEST_CROPS="2"
python Track3/final_anpr.py
```

If processing is still too slow, set `ANPR_FRAME_STRIDE="2"` to analyze every second frame. This is faster but can reduce tracking accuracy. `ANPR_IMG_SIZE=640` is the fastest option; `960` is a balanced setting.

## Docker

`docker compose up -d` starts PostgreSQL/PostGIS, Redis, and Kafka. Kafka failures do not prevent the local JSON result path from being used by the integration API.
