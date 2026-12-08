from typing import Any

import numpy as np
from rasterio.features import shapes
from rasterio.warp import transform_geom

VALID_SCL_CLASSES = [4, 5, 6, 7]
CLOUD_SCL_CLASSES = [3, 8, 9, 10]


def safe_norm_diff(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    denom = a + b
    out = np.where(np.abs(denom) > 1e-6, (a - b) / denom, np.nan)
    return np.clip(out, -1.0, 1.0).astype(np.float32)


def compute_masks_and_indices(
    scl: np.ndarray,
    bands_raw: dict[str, np.ndarray],
    ref_mask: np.ndarray,
) -> tuple[np.ndarray, np.ndarray, dict[str, np.ndarray]]:
    """Build per-pixel clear/cloud masks from SCL and compute NDVI, NDRE, NDMI, NDWI."""
    clear_pixel = np.isin(scl, VALID_SCL_CLASSES) & ref_mask[None, :, :]
    cloud_pixel = np.isin(scl, CLOUD_SCL_CLASSES) & ref_mask[None, :, :]

    b03 = np.where(clear_pixel, bands_raw["B03"], np.nan)
    b04 = np.where(clear_pixel, bands_raw["B04"], np.nan)
    b05 = np.where(clear_pixel, bands_raw["B05"], np.nan)
    b08 = np.where(clear_pixel, bands_raw["B08"], np.nan)
    b11 = np.where(clear_pixel, bands_raw["B11"], np.nan)

    indices = {
        "NDVI": safe_norm_diff(b08, b04),
        "NDRE": safe_norm_diff(b08, b05),
        "NDMI": safe_norm_diff(b08, b11),
        "NDWI": safe_norm_diff(b03, b08),
    }
    return clear_pixel, cloud_pixel, indices


def extract_cloud_features(
    cloud_mask_t: np.ndarray,
    transform: Any,
    utm_epsg: int,
    cloud_pct: float,
) -> list[dict[str, Any]]:
    """Vectorize cloud/shadow pixels for a single pass into WGS84 GeoJSON features."""
    features: list[dict[str, Any]] = []
    c_grid = cloud_mask_t.astype(np.uint8)
    for geom_utm, val in shapes(c_grid, mask=(c_grid > 0), transform=transform):
        if int(val) == 1:
            geom_wgs84 = transform_geom(f"EPSG:{utm_epsg}", "EPSG:4326", geom_utm)
            features.append({
                "type": "Feature",
                "geometry": geom_wgs84,
                "properties": {"type": "cloud", "cloud_pct": cloud_pct},
            })
    return features


def summarize_pass_indices(
    indices: dict[str, np.ndarray],
    ref_mask: np.ndarray,
    pass_t: int,
    clear_count: int,
) -> dict[str, float | None]:
    """Compute field-wide arithmetic mean for each spectral index on a given pass."""
    if clear_count <= 0:
        return {"NDVI": None, "NDRE": None, "NDMI": None, "NDWI": None}

    return {
        name: round(float(np.nanmean(indices[name][pass_t][ref_mask])), 3)
        for name in ("NDVI", "NDRE", "NDMI", "NDWI")
    }