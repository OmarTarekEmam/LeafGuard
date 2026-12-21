# LeafGuard

LeafGuard is a React dashboard and FastAPI service for analyzing potato fields
with Sentinel-2 imagery. The frontend displays spectral indices, pass history,
cloud cover, and field overlays.

## Requirements

- Python 3.13
- Node.js 24.x and npm
- Internet access for Sentinel-2 scene discovery and imagery from Microsoft
  Planetary Computer

## Run locally on Windows

Open two PowerShell terminals from the repository root.

### 1. Start the backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API is available at `http://127.0.0.1:8000`; interactive API documentation
is at `http://127.0.0.1:8000/docs`.

The current API does not require MongoDB to start. The optional persistence
helper reads `LEAFGUARD_MONGO_URI` and `LEAFGUARD_DB_NAME`; their defaults are
`mongodb://localhost:27017` and `leafguard`. If you need custom values, put
them in `backend/.env`. That file is ignored by Git and should not contain
credentials that you share publicly.

### 2. Start the frontend

In the second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. The frontend uses
`http://127.0.0.1:8000` as its default API URL. To override it locally, create
`frontend/.env.local` with:

```dotenv
VITE_API_BASE=http://127.0.0.1:8000
```

The frontend opens at a static demo login. Use `dan@dan.com` with password
`123`. Sign-in and sign-out require confirmation; this is a demo-only gate, not
production authentication. After signing in, use **Field overview** to create or
select a field, then open its satellite dashboard. Field boundaries and
planting dates are stored in the browser. See [frontend/README.md](frontend/README.md)
for the field workflow and source layout.

### Optional Ralstonia model

The spectral-indices analysis works without a trained model. The Ralstonia
machine-learning mode is unavailable until a compatible
`backend/ml/leafguard_iso_forest.joblib` artifact is provided. The model
artifact is not included in this repository.

## Build the frontend

From `frontend/`, run:

```powershell
npm run build
```