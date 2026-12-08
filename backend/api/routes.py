from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, HTTPException

from api.schemas import AnalyzeRequest
from ml.scorer import get_model_status
from services.pipeline import run_sentinel2_analysis

router = APIRouter(prefix="/api/fields", tags=["fields"])


def _compute_utm_epsg(geojson_poly: dict[str, Any]) -> int:
    coords = geojson_poly.get("coordinates", [[]])[0]
    if not coords or len(coords) < 4:
        raise ValueError("Invalid polygon geometry: at least 4 coordinate pairs required.")

    ring = coords[:-1] if coords[0] == coords[-1] else coords
    avg_lon = sum(float(pt[0]) for pt in ring) / len(ring)
    avg_lat = sum(float(pt[1]) for pt in ring) / len(ring)

    zone = int((avg_lon + 180.0) // 6.0) + 1
    zone = max(1, min(zone, 60))
    return (32600 if avg_lat >= 0 else 32700) + zone


@router.get("/model-status")
def read_model_status() -> dict[str, Any]:
    return get_model_status()


@router.post("/analyze")
def analyze_field(payload: AnalyzeRequest) -> dict[str, Any]:
    try:
        plant_dt = datetime.strptime(payload.planting_date, "%Y-%m-%d").date()
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail="Invalid planting_date format (expected YYYY-MM-DD).",
        ) from exc

    if plant_dt > datetime.now(timezone.utc).date():
        raise HTTPException(status_code=400, detail="Planting date cannot be in the future.")

    try:
        utm_epsg = _compute_utm_epsg(payload.geometry)
        field_id = payload.field_id or payload.field_name.lower().replace(" ", "_")
        return run_sentinel2_analysis(
            geojson_poly=payload.geometry,
            utm_epsg=utm_epsg,
            planting_date=payload.planting_date,
            crop_type=payload.crop_type,
            field_id=field_id,
            model_mode=payload.model_mode,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Satellite analysis failed: {exc}") from exc