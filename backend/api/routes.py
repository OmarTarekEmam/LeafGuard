from datetime import datetime, timezone, date, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from api.auth import current_user
from api.fields import field_access, database_error
from db.postgres import get_engine
from sqlalchemy.exc import SQLAlchemyError
from fastapi.encoders import jsonable_encoder
from sqlalchemy import text
import json

from api.schemas import AnalyzeRequest
from ml.scorer import get_model_status
from services.pipeline import run_sentinel2_analysis, compute_next_sentinel2_pass
from services.stac import NoScenesFound

router = APIRouter(prefix="/api/fields", tags=["fields"], dependencies=[Depends(current_user)])


@router.get("/{field_id}/analysis")
def saved_analysis(field_id: int, model_mode: str = "spectral_indices", user=Depends(current_user)):
    try:
        with get_engine().connect() as conn:
            field_access(conn, field_id, user)
            row = conn.execute(text("""SELECT details FROM sentinel2_image
                WHERE field_id=:id AND model_mode=:mode AND details ? 'dashboard_result'
                ORDER BY acquisition_date DESC LIMIT 1"""), {"id": field_id, "mode": model_mode}).scalar_one_or_none()
            return row
    except (SQLAlchemyError, RuntimeError) as exc:
        database_error(exc)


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
def analyze_field(payload: AnalyzeRequest, user=Depends(current_user)) -> dict[str, Any]:
    if payload.field_id is not None:
        try:
            field_id = int(payload.field_id)
        except ValueError as exc:
            raise HTTPException(422, "Invalid field ID.") from exc
        try:
            with get_engine().connect() as conn:
                field_access(conn, field_id, user)
        except (SQLAlchemyError, RuntimeError) as exc:
            database_error(exc)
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
        saved = saved_analysis(int(payload.field_id), payload.model_mode, user) if payload.field_id else None
        previous = saved.get("dashboard_result") if saved else None
        start = None
        if previous and previous.get("passes"):
            start = date.fromisoformat(max(p["date"] for p in previous["passes"])) + timedelta(days=1)
        if start and start > datetime.now(timezone.utc).date():
            result = previous
        else:
            try:
                result = run_sentinel2_analysis(
                    geojson_poly=payload.geometry, utm_epsg=utm_epsg,
                    planting_date=payload.planting_date, crop_type=payload.crop_type,
                    field_id=field_id, model_mode=payload.model_mode,
                    start_date=start.isoformat() if start else None,
                )
            except NoScenesFound:
                if not previous:
                    raise
                result = previous
            if previous and result is not previous:
                passes = {p["date"]: p for p in previous["passes"]}
                passes.update({p["date"]: p for p in result["passes"]})
                result["passes"] = [passes[d] for d in sorted(passes)]
                result["timeline"] = sorted(
                    {p["date"]: p for p in previous["timeline"] + result["timeline"]}.values(),
                    key=lambda p: p["date"],
                )
                latest = next((p for p in reversed(result["passes"]) if not p["is_cloudy"]), result["passes"][-1])
                result.update({k: latest[k] for k in (
                    "indices", "index_overlays", "ralstonia_summary", "stress_zones_geojson", "sensor_placements"
                )})
                result["latest_pass_date"] = latest["date"]
                result["next_expected_pass_date"] = compute_next_sentinel2_pass(result["timeline"])
        if payload.field_id is not None:
            details = {"dashboard_result": jsonable_encoder(result),
                       "checked_at": datetime.now(timezone.utc).isoformat()}
            with get_engine().begin() as conn:
                field_access(conn, int(payload.field_id), user)
                conn.execute(text("""INSERT INTO sentinel2_image
                    (field_id, acquisition_date, model_mode, details)
                    VALUES (:id, :date, :mode, CAST(:details AS jsonb))
                    ON CONFLICT (field_id, acquisition_date, model_mode)
                    DO UPDATE SET details=sentinel2_image.details || EXCLUDED.details"""),
                    {"id": int(payload.field_id), "date": result["latest_pass_date"],
                     "mode": payload.model_mode, "details": json.dumps(details)})
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Satellite analysis failed: {exc}") from exc
