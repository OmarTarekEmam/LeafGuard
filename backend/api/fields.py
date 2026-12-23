from datetime import date
import json
import math

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from shapely.geometry import shape
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from db.postgres import get_engine
from api.auth import current_user

router = APIRouter(prefix="/api/fields", tags=["field storage"])


class FieldInput(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    crop: str = Field(default="Potato", min_length=1, max_length=100)
    geometry: dict
    plantingDate: date

    @field_validator("name", "crop")
    @classmethod
    def strip_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Must not be blank.")
        return value.strip()

    @field_validator("geometry")
    @classmethod
    def validate_polygon(cls, value: dict) -> dict:
        try:
            if value.get("type") != "Polygon" or "crs" in value:
                raise ValueError("Expected a WGS84 GeoJSON Polygon.")
            rings = value.get("coordinates")
            if not isinstance(rings, list) or not rings:
                raise ValueError("Polygon coordinates are required.")
            for ring in rings:
                if (not isinstance(ring, list) or len(ring) < 4 or ring[0] != ring[-1]
                        or any(not isinstance(point, list) or len(point) != 2
                               or not all(isinstance(n, (int, float)) and math.isfinite(n) for n in point)
                               for point in ring)):
                    raise ValueError("Polygon rings must contain closed 2D coordinate pairs.")
            polygon = shape(value)
            bounds = polygon.bounds
            if (polygon.geom_type != "Polygon" or polygon.is_empty
                    or not polygon.is_valid or len(bounds) != 4
                    or not all(math.isfinite(n) for n in bounds)
                    or bounds[0] < -180 or bounds[2] > 180
                    or bounds[1] < -90 or bounds[3] > 90
                    or polygon.has_z):
                raise ValueError("Invalid WGS84 polygon.")
        except (TypeError, KeyError, IndexError, AttributeError) as exc:
            raise ValueError("Invalid WGS84 polygon.") from exc
        return value


FIELD_COLUMNS = """
    field_id AS id, name, crop_type AS crop, area,
    planting_date AS "plantingDate", ST_AsGeoJSON(boundary, 15)::json AS geometry
"""

CREATOR_COLUMN = """
    , (SELECT json_build_object('id', i.inspector_id, 'name', i.name, 'email', i.email)
       FROM inspector i WHERE i.inspector_id = field.owner_id) AS creator
"""

FRESHNESS_COLUMN = """
    , (SELECT (SELECT max(p->>'date')
               FROM jsonb_array_elements(s.details->'dashboard_result'->'passes') p
               WHERE NOT (p->>'is_cloudy')::boolean)
       FROM sentinel2_image s WHERE s.field_id=field.field_id
       AND s.details ? 'dashboard_result'
       ORDER BY s.details->>'checked_at' DESC NULLS LAST LIMIT 1) AS "latestClearPassDate"
"""

def visible_columns(user):
    return FIELD_COLUMNS + FRESHNESS_COLUMN + (CREATOR_COLUMN if user["role"] == "admin" else "")


def field_row(row):
    result = dict(row)
    result["area"] = float(result["area"] or 0)
    result["plantingDate"] = result["plantingDate"].isoformat()
    return result


def database_error(exc: Exception):
    raise HTTPException(status_code=503, detail="Database unavailable or schema not initialized.") from exc


def field_access(conn, field_id, user):
    row = conn.execute(text("""SELECT field_id FROM field WHERE field_id=:id AND NOT is_archived
        AND (:admin OR EXISTS (SELECT 1 FROM inspector_field a
            WHERE a.field_id=field.field_id AND a.inspector_id=:user))"""),
        {"id": field_id, "admin": user["role"] == "admin", "user": user["id"]}).first()
    if not row:
        raise HTTPException(404, "Field not found.")


@router.get("")
def list_fields(user=Depends(current_user)):
    try:
        with get_engine().connect() as connection:
            rows = connection.execute(text(
                f"""SELECT {visible_columns(user)} FROM field WHERE NOT is_archived
                AND (:admin OR EXISTS (SELECT 1 FROM inspector_field a
                    WHERE a.field_id=field.field_id AND a.inspector_id=:user)) ORDER BY field_id"""
            ), {"admin": user["role"] == "admin", "user": user["id"]}).mappings()
            return [field_row(row) for row in rows]
    except (SQLAlchemyError, RuntimeError) as exc:
        database_error(exc)


def save_field(payload: FieldInput, user, field_id: int | None = None):
    params = {
        "name": payload.name, "crop": payload.crop.lower(),
        "date": payload.plantingDate, "geometry": json.dumps(payload.geometry),
        "id": field_id,
    }
    try:
        with get_engine().begin() as connection:
            if field_id is not None:
                field_access(connection, field_id, user)
            # Calculate hectares on the earth's surface using PostGIS geography.
            area = connection.execute(text("""
                SELECT ST_Area(ST_SetSRID(ST_GeomFromGeoJSON(:geometry), 4326)::geography) / 10000
            """), params).scalar_one()
            if not 0.05 <= area <= 1000:
                raise HTTPException(status_code=422, detail="Field area must be between 0.05 and 1,000 hectares.")
            params["area"] = round(area, 2)
            if field_id is None:
                field_id = connection.execute(text("""
                    INSERT INTO field (name, crop_type, planting_date, boundary, location, area, owner_id)
                    VALUES (:name, :crop, :date,
                        ST_SetSRID(ST_GeomFromGeoJSON(:geometry), 4326),
                        ST_PointOnSurface(ST_SetSRID(ST_GeomFromGeoJSON(:geometry), 4326))::geography, :area, :owner)
                    RETURNING field_id
                """), {**params, "owner": user["id"] if user["role"] == "inspector" else None}).scalar_one()
                if user["role"] == "inspector":
                    connection.execute(text("INSERT INTO inspector_field (inspector_id, field_id) VALUES (:user, :id)"),
                                       {"user": user["id"], "id": field_id})
            else:
                updated = connection.execute(text("""
                    UPDATE field SET name=:name, crop_type=:crop, planting_date=:date,
                        boundary=ST_SetSRID(ST_GeomFromGeoJSON(:geometry), 4326),
                        location=ST_PointOnSurface(ST_SetSRID(ST_GeomFromGeoJSON(:geometry), 4326))::geography,
                        area=:area
                    WHERE field_id=:id AND NOT is_archived RETURNING field_id
                """), params).scalar_one_or_none()
                if updated is None:
                    raise HTTPException(status_code=404, detail="Field not found.")
                connection.execute(text("""UPDATE sentinel2_image
                    SET details=details - 'dashboard_result' - 'checked_at'
                    WHERE field_id=:id AND details ? 'dashboard_result'"""), {"id": field_id})
            row = connection.execute(text(
                f"SELECT {visible_columns(user)} FROM field WHERE field_id=:id"
            ), {"id": field_id}).mappings().one()
            return field_row(row)
    except (SQLAlchemyError, RuntimeError) as exc:
        database_error(exc)


@router.post("", status_code=201)
def create_field(payload: FieldInput, user=Depends(current_user)):
    return save_field(payload, user)


@router.put("/{field_id}")
def update_field(field_id: int, payload: FieldInput, user=Depends(current_user)):
    return save_field(payload, user, field_id)


@router.delete("/{field_id}", status_code=204)
def archive_field(field_id: int, user=Depends(current_user)):
    try:
        with get_engine().begin() as connection:
            field_access(connection, field_id, user)
            result = connection.execute(text("""
                UPDATE field SET is_archived=TRUE WHERE field_id=:id AND NOT is_archived
                RETURNING field_id
            """), {"id": field_id}).scalar_one_or_none()
            if result is None:
                raise HTTPException(status_code=404, detail="Field not found.")
    except (SQLAlchemyError, RuntimeError) as exc:
        database_error(exc)
