from datetime import datetime, timezone
from typing import Any

import numpy as np
import pandas as pd
import planetary_computer
import pystac_client
from odc.stac import load as stac_load
from rasterio.features import geometry_mask
from rasterio.warp import transform_geom

STAC_URL = "https://planetarycomputer.microsoft.com/api/stac/v1"
BANDS = ["B02", "B03", "B04", "B05", "B08", "B11", "SCL"]

class NoScenesFound(ValueError):
    pass


def fetch_sentinel2_cube(
    geojson_poly: dict[str, Any],
    utm_epsg: int,
    planting_date: str,
    start_date: str | None = None,
) -> dict[str, Any]:
    """Query Planetary Computer Sentinel-2 L2A scenes and load BOA-calibrated reflectance."""
    today_str = datetime.now(timezone.utc).date().isoformat()
    date_range = f"{start_date or planting_date}/{today_str}"

    catalog = pystac_client.Client.open(
        STAC_URL,
        modifier=planetary_computer.sign_inplace,
    )
    search = catalog.search(
        collections=["sentinel-2-l2a"],
        intersects=geojson_poly,
        datetime=date_range,
        query={"eo:cloud_cover": {"lt": 95}},
    )
    items = list(search.items())
    if not items:
        raise NoScenesFound(f"No Sentinel-2 scenes found in {date_range}.")

    baseline_by_day: dict[str, float] = {}
    for item in items:
        if item.datetime is None:
            continue
        day_str = item.datetime.date().isoformat()
        pb_raw = item.properties.get("s2:processing_baseline", "04.00")
        try:
            pb_val = float(pb_raw)
        except (TypeError, ValueError):
            pb_val = 4.0 if day_str >= "2022-01-25" else 3.0
        baseline_by_day[day_str] = 1000.0 if pb_val >= 4.0 else 0.0

    ds = stac_load(
        items,
        bands=BANDS,
        intersects=geojson_poly,
        crs=f"EPSG:{utm_epsg}",
        resolution=10,
        groupby="solar_day",
        resampling={"SCL": "nearest", "*": "bilinear"},
        chunks={},
    )

    transform = ds.odc.geobox.transform
    utm_poly = transform_geom("EPSG:4326", f"EPSG:{utm_epsg}", geojson_poly)
    height, width = ds.sizes["y"], ds.sizes["x"]

    ref_mask = geometry_mask(
        [utm_poly],
        out_shape=(height, width),
        transform=transform,
        invert=True,
        all_touched=True,
    )

    total_px = int(ref_mask.sum())
    if total_px < 10:
        raise ValueError("Selected field area is too small (< 1,000 m² / 10 Sentinel-2 pixels).")

    times = pd.DatetimeIndex(ds.time.values)
    offsets = np.array(
        [baseline_by_day.get(t.date().isoformat(), 1000.0) for t in times],
        dtype=np.float32,
    )[:, None, None]

    def _to_reflectance(band_name: str) -> np.ndarray:
        raw = ds[band_name].values.astype(np.float32)
        return np.maximum(raw - offsets, 0.0) / 10000.0

    bands_raw = {
        band: _to_reflectance(band)
        for band in ("B02", "B03", "B04", "B05", "B08", "B11")
    }

    return {
        "transform": transform,
        "ref_mask": ref_mask,
        "total_px": total_px,
        "shape": (height, width),
        "scl": ds["SCL"].values,
        "times": times,
        "bands_raw": bands_raw,
    }
