from datetime import datetime, timedelta
from typing import Any

import numpy as np
import pandas as pd
from rasterio.features import shapes
from rasterio.warp import transform_geom
from scipy.ndimage import label
from shapely.geometry import mapping, shape as shapely_shape

from ml.features import build_ralstonia_features
from ml.scorer import get_model_status, score_pixel_passes
from services.raster_renderer import build_pass_rasters
from services.spectral import (
    compute_masks_and_indices,
    extract_cloud_features,
    summarize_pass_indices,
)
from services.stac import fetch_sentinel2_cube

FLAGGED_ZONES = {"watch", "stressed", "infected"}


def compute_next_sentinel2_pass(timeline: list[dict]) -> str | None:
    """
    Calculate the true next Sentinel-2 overpass date from the field's actual
    acquisition history, accounting for both 5-day single-orbit and 2-3 day
    dual-orbit overlap zones.
    """
    pass_dates = sorted({
        datetime.strptime(item["date"], "%Y-%m-%d").date()
        for item in timeline
        if item.get("date")
    })
    if not pass_dates:
        return None

    latest_pass = pass_dates[-1]
    today = datetime.utcnow().date()

    # Keep passes from the last 30 days to identify active relative orbits (mod 5 days)
    recent_passes = [d for d in pass_dates if (latest_pass - d).days <= 30] or pass_dates
    latest_by_orbit: dict[int, date] = {}
    for d in recent_passes:
        phase = d.toordinal() % 5
        if phase not in latest_by_orbit or d > latest_by_orbit[phase]:
            latest_by_orbit[phase] = d

    candidates: list[date] = []
    for last_orbit_date in latest_by_orbit.values():
        nxt = last_orbit_date + timedelta(days=5)
        while nxt <= latest_pass or nxt < today:
            nxt += timedelta(days=5)
        candidates.append(nxt)

    return min(candidates).isoformat() if candidates else None


def _zone_center(geom_wgs84: dict[str, Any]) -> tuple[float, float]:
    """Return (lat, lng) of a point guaranteed to lie inside the patch."""
    try:
        pt = shapely_shape(geom_wgs84).representative_point()
        return round(pt.y, 6), round(pt.x, 6)
    except Exception:
        ring = geom_wgs84.get("coordinates", [[]])[0]
        pts = ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring
        if not pts:
            return 0.0, 0.0
        lng = round(sum(p[0] for p in pts) / len(pts), 6)
        lat = round(sum(p[1] for p in pts) / len(pts), 6)
        return lat, lng


def _build_stress_zones(
    scored_sub: pd.DataFrame,
    grid_shape: tuple[int, int],
    transform: Any,
    utm_epsg: int,
    field_geometry: dict[str, Any],
) -> tuple[float, float, str, list[dict[str, Any]]]:
    """Aggregate flagged pixels and clip their polygons to the selected field."""
    max_focal_risk = round(float(np.percentile(scored_sub["ralstonia_pct"], 95)), 1)
    stressed_px = scored_sub[scored_sub["ralstonia_pct"] >= 50.0]
    affected_area_pct = round(100.0 * len(stressed_px) / max(len(scored_sub), 1), 1)
    field_boundary_utm = shapely_shape(
        transform_geom(
            "EPSG:4326",
            f"EPSG:{utm_epsg}",
            field_geometry,
        )
    )

    if max_focal_risk >= 60.0 or affected_area_pct >= 10.0:
        status = "stressed"
    elif max_focal_risk >= 35.0:
        status = "watch"
    else:
        status = "normal"

    flag_grid = np.zeros(grid_shape, dtype=np.uint8)
    flagged = scored_sub[scored_sub["zone"].isin(["watch", "stressed"])]
    flag_grid[flagged["row"].to_numpy(), flagged["col"].to_numpy()] = 1

    geojson_features: list[dict[str, Any]] = []
    patch_grid, num_patches = label(flag_grid)
    if num_patches > 0:
        scored_sub = scored_sub.copy()
        scored_sub["patch_id"] = patch_grid[
            scored_sub["row"].to_numpy(), scored_sub["col"].to_numpy()
        ]
        patch_stats = (
            scored_sub[scored_sub["patch_id"] > 0]
            .groupby("patch_id")
            .agg(
                mean_risk_pct=("ralstonia_pct", "mean"),
                max_risk_pct=("ralstonia_pct", "max"),
                primary_driver=("primary_driver", lambda s: s.mode().iloc[0]),
            )
            .to_dict("index")
        )
        for geom_utm, pid_val in shapes(
            patch_grid.astype(np.int32),
            mask=(patch_grid > 0),
            transform=transform,
        ):
            pid = int(pid_val)
            stats = patch_stats.get(pid)
            if not stats:
                continue

            clipped_utm = shapely_shape(geom_utm).intersection(field_boundary_utm)
            if clipped_utm.is_empty or clipped_utm.area <= 0:
                continue

            geom_wgs84 = transform_geom(
                f"EPSG:{utm_epsg}",
                "EPSG:4326",
                mapping(clipped_utm),
            )
            zone_label = "stressed" if stats["max_risk_pct"] >= 60.0 else "watch"
            center_lat, center_lng = _zone_center(geom_wgs84)

            geojson_features.append({
                "type": "Feature",
                "geometry": geom_wgs84,
                "properties": {
                    "patch_id": pid,
                    "zone": zone_label,
                    "mean_risk_pct": round(float(stats["mean_risk_pct"]), 1),
                    "max_risk_pct": round(float(stats["max_risk_pct"]), 1),
                    "area_m2": int(round(clipped_utm.area)),
                    "primary_driver": stats["primary_driver"],
                    "center_lat": center_lat,
                    "center_lng": center_lng,
                },
            })

    return max_focal_risk, affected_area_pct, status, geojson_features


def _build_sensor_placements(stress_geojson: dict[str, Any]) -> list[dict[str, Any]]:
    """One suggested LeafGuard IoT sensor location per flagged zone."""
    placements: list[dict[str, Any]] = []
    for i, feat in enumerate(stress_geojson.get("features", []), start=1):
        props = feat.get("properties", {})
        if props.get("zone") not in FLAGGED_ZONES:
            continue

        lat = props.get("center_lat")
        lng = props.get("center_lng")
        if lat is None or lng is None:
            lat, lng = _zone_center(feat.get("geometry", {}))

        placements.append({
            "sensor_id": f"LG-IOT-{i}",
            "patch_id": props.get("patch_id", i),
            "severity": props.get("zone", "watch"),
            "infection_risk_pct": props.get("max_risk_pct", 0),
            "area_m2": props.get("area_m2", 0),
            "primary_driver": props.get("primary_driver", "Spectral Anomaly"),
            "lat": lat,
            "lng": lng,
        })
    return placements


def run_sentinel2_analysis(
    geojson_poly: dict[str, Any],
    utm_epsg: int,
    planting_date: str,
    crop_type: str = "potato",
    field_id: str = "field_1",
    model_mode: str = "auto",
    start_date: str | None = None,
) -> dict[str, Any]:
    """Orchestrate Sentinel-2 fetch, spectral indices, ML risk scoring, and map overlays."""
    cube = fetch_sentinel2_cube(
        geojson_poly=geojson_poly,
        utm_epsg=utm_epsg,
        planting_date=planting_date,
        start_date=start_date,
    )

    transform = cube["transform"]
    ref_mask = cube["ref_mask"]
    total_px = cube["total_px"]
    times = cube["times"]
    bands_raw = cube["bands_raw"]

    clear_pixel, cloud_pixel, idx = compute_masks_and_indices(
        scl=cube["scl"],
        bands_raw=bands_raw,
        ref_mask=ref_mask,
    )

    clear_frac_all = clear_pixel.sum(axis=(1, 2)) / float(total_px)
    usable_t = np.nonzero(clear_frac_all >= 0.40)[0]

    scored_df = pd.DataFrame()
    active_mode = "phenology_gated"
    if len(usable_t) > 0:
        sub_idx = {k: v[usable_t] for k, v in idx.items()}
        features_df = build_ralstonia_features(
            idx=sub_idx,
            ref_mask=ref_mask,
            times=times[usable_t],
            planting_date=planting_date,
            crop_type=crop_type,
            field_id=field_id,
        )
        if not features_df.empty:
            scored_df, active_mode = score_pixel_passes(
                features_df,
                requested_mode=model_mode,
            )

    plant_dt = datetime.strptime(planting_date, "%Y-%m-%d").date()
    all_passes: list[dict[str, Any]] = []
    timeline: list[dict[str, Any]] = []

    for t in range(len(times)):
        pass_date_str = times[t].date().isoformat()
        dap_t = max((times[t].date() - plant_dt).days, 0)

        clear_count = int(clear_pixel[t].sum())
        cloud_count = int(cloud_pixel[t].sum())
        cloud_pct = round(100.0 * cloud_count / float(total_px), 1)
        clear_pct = round(100.0 * clear_count / float(total_px), 1)
        is_cloudy_pass = clear_pct < 40.0 or cloud_pct >= 50.0

        cloud_features = (
            extract_cloud_features(cloud_pixel[t], transform, utm_epsg, cloud_pct)
            if cloud_count > 0
            else []
        )
        pass_indices = summarize_pass_indices(idx, ref_mask, t, clear_count)
        pass_rasters = build_pass_rasters(
            idx=idx,
            rgb_bands=(bands_raw["B04"], bands_raw["B03"], bands_raw["B02"]),
            cloud_mask_t=cloud_pixel[t],
            pass_t=t,
            ref_mask=ref_mask,
            geojson_poly=geojson_poly,
            src_transform=transform,
            utm_epsg=utm_epsg,
        )

        max_focal_risk = 0.0
        affected_area_pct = 0.0
        status = "cloudy" if is_cloudy_pass else "normal"
        geojson_features: list[dict[str, Any]] = []

        if not is_cloudy_pass and not scored_df.empty:
            sub = scored_df[scored_df["pass_date"] == times[t]]
            if not sub.empty:
                max_focal_risk, affected_area_pct, status, geojson_features = (
                    _build_stress_zones(
                        scored_sub=sub,
                        grid_shape=cube["shape"],
                        transform=transform,
                        utm_epsg=utm_epsg,
                        field_geometry=geojson_poly,
                    )
                )

        stress_fc = {"type": "FeatureCollection", "features": geojson_features}
        sensor_placements = (
            _build_sensor_placements(stress_fc)
            if active_mode == "ralstonia_ml" and not is_cloudy_pass
            else []
        )

        all_passes.append({
            "date": pass_date_str,
            "dap": dap_t,
            "is_cloudy": is_cloudy_pass,
            "cloud_pct": cloud_pct,
            "indices": pass_indices,
            "index_overlays": pass_rasters,
            "cloud_zones_geojson": {
                "type": "FeatureCollection",
                "features": cloud_features,
            },
            "ralstonia_summary": {
                "max_focal_risk_pct": max_focal_risk,
                "affected_area_pct": affected_area_pct,
                "status": status,
                "model_mode": active_mode,
                "clear_passes_analyzed": int(len(usable_t)),
            },
            "stress_zones_geojson": stress_fc,
            "sensor_placements": sensor_placements,
        })

        timeline.append({
            "date": pass_date_str,
            "is_clear": not is_cloudy_pass,
            "cloud_pct": cloud_pct,
        })

    clear_only = [p for p in all_passes if not p["is_cloudy"]]
    latest = clear_only[-1] if clear_only else all_passes[-1]
    latest_dt = datetime.strptime(all_passes[-1]["date"], "%Y-%m-%d").date()
    next_expected = (latest_dt + timedelta(days=5)).isoformat()

    return {
        "model_info": get_model_status(),
        "active_mode": active_mode,
        "latest_pass_date": latest["date"],
        "next_expected_pass_date": compute_next_sentinel2_pass(timeline),
        "indices": latest["indices"],
        "index_overlays": latest["index_overlays"],
        "ralstonia_summary": latest["ralstonia_summary"],
        "stress_zones_geojson": latest["stress_zones_geojson"],
        "sensor_placements": latest["sensor_placements"],
        "passes": all_passes,
        "timeline": timeline,
    }
