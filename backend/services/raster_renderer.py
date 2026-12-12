import base64
import struct
import zlib
from typing import Any

import numpy as np
from rasterio.enums import Resampling
from rasterio.features import geometry_mask
from rasterio.warp import calculate_default_transform, reproject
from scipy.ndimage import distance_transform_edt

INDEX_COLOR_RAMPS: dict[str, list[tuple[int, int, int]]] = {
    "NDVI": [
        (165, 0, 38),
        (215, 48, 39),
        (244, 109, 67),
        (253, 174, 97),
        (254, 224, 139),
        (217, 239, 139),
        (166, 217, 106),
        (102, 189, 99),
        (26, 152, 80),
        (0, 104, 55),
    ],
    "NDRE": [
        (165, 0, 38),
        (215, 48, 39),
        (244, 109, 67),
        (253, 174, 97),
        (254, 224, 139),
        (217, 239, 139),
        (166, 217, 106),
        (102, 189, 99),
        (26, 152, 80),
        (0, 104, 55),
    ],
    "NDMI": [
        (140, 45, 4),
        (204, 76, 2),
        (236, 112, 20),
        (254, 153, 41),
        (254, 196, 79),
        (254, 227, 145),
        (127, 205, 187),
        (65, 182, 196),
        (29, 145, 192),
        (12, 44, 132),
    ],
    "NDWI": [
        (153, 52, 4),
        (217, 95, 14),
        (254, 153, 41),
        (254, 196, 79),
        (255, 255, 191),
        (199, 233, 180),
        (127, 205, 187),
        (65, 182, 196),
        (44, 127, 184),
        (37, 52, 148),
    ],
}

CLOUD_PIXEL_RGBA = (255, 255, 255, 245)  # #FFFFFF Cloudiness


def encode_rgba_png(rgba: np.ndarray) -> str:
    h, w, _ = rgba.shape
    raw_rows = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))

    def _chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + _chunk(b"IHDR", ihdr)
        + _chunk(b"IDAT", zlib.compress(raw_rows, level=6))
        + _chunk(b"IEND", b"")
    )
    return "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")


def build_pass_rasters(
    idx: dict[str, np.ndarray],
    rgb_bands: tuple[np.ndarray, np.ndarray, np.ndarray],
    cloud_mask_t: np.ndarray,
    pass_t: int,
    ref_mask: np.ndarray,
    geojson_poly: dict[str, Any],
    src_transform: Any,
    utm_epsg: int,
) -> dict[str, Any]:
    """Generate smooth bicubic index heatmaps and numeric 40x40 probe grids."""
    src_crs = f"EPSG:{utm_epsg}"
    dst_crs = "EPSG:4326"
    src_h, src_w = ref_mask.shape

    west = src_transform.c
    north = src_transform.f
    east = west + src_w * src_transform.a
    south = north + src_h * src_transform.e

    base_transform, base_w, base_h = calculate_default_transform(
        src_crs, dst_crs, src_w, src_h, west, south, east, north
    )

    max_dim = max(base_w, base_h, 1)
    scale = max(12, int(np.ceil(360.0 / max_dim)))
    dst_w = min(base_w * scale, 640)
    dst_h = min(base_h * scale, 640)
    dst_transform = base_transform * base_transform.scale(
        base_w / float(dst_w), base_h / float(dst_h)
    )

    dst_west = dst_transform.c
    dst_north = dst_transform.f
    dst_east = dst_west + dst_w * dst_transform.a
    dst_south = dst_north + dst_h * dst_transform.e
    leaflet_bounds = [[dst_south, dst_west], [dst_north, dst_east]]

    inside = geometry_mask(
        [geojson_poly],
        out_shape=(dst_h, dst_w),
        transform=dst_transform,
        invert=True,
        all_touched=False,
    )
    if not np.any(inside):
        inside = geometry_mask(
            [geojson_poly],
            out_shape=(dst_h, dst_w),
            transform=dst_transform,
            invert=True,
            all_touched=True,
        )

    dst_cloud = np.zeros((dst_h, dst_w), dtype=np.float32)
    reproject(
        source=cloud_mask_t.astype(np.float32),
        destination=dst_cloud,
        src_transform=src_transform,
        src_crs=src_crs,
        dst_transform=dst_transform,
        dst_crs=dst_crs,
        resampling=Resampling.bilinear,
    )
    is_cloud_hi = inside & (dst_cloud > 0.6)

    layers: dict[str, str] = {}
    ranges: dict[str, list[float]] = {}
    probe_grids: dict[str, list[list[float | str | None]]] = {}

    probe_h, probe_w = min(dst_h, 40), min(dst_w, 40)
    row_idx = np.linspace(0, dst_h - 1, probe_h).astype(int)
    col_idx = np.linspace(0, dst_w - 1, probe_w).astype(int)
    probe_inside = inside[np.ix_(row_idx, col_idx)]
    probe_cloudy = is_cloud_hi[np.ix_(row_idx, col_idx)]

    # 1. True-color RGB snapshot for PNG download
    b04_t, b03_t, b02_t = rgb_bands[0][pass_t], rgb_bands[1][pass_t], rgb_bands[2][pass_t]
    rgb_rgba = np.zeros((dst_h, dst_w, 4), dtype=np.uint8)
    for ch_i, band_arr in enumerate((b04_t, b03_t, b02_t)):
        src_b = np.where(ref_mask, band_arr, np.nan).astype(np.float32)
        invalid_b = ~np.isfinite(src_b)
        if np.all(invalid_b):
            continue
        _, nearest_b = distance_transform_edt(invalid_b, return_indices=True)
        filled_b = src_b[tuple(nearest_b)]

        dst_b = np.zeros((dst_h, dst_w), dtype=np.float32)
        reproject(
            source=filled_b,
            destination=dst_b,
            src_transform=src_transform,
            src_crs=src_crs,
            dst_transform=dst_transform,
            dst_crs=dst_crs,
            resampling=Resampling.bilinear,
        )
        if np.any(inside):
            scaled = np.clip((dst_b[inside] - 0.02) / 0.30, 0.0, 1.0)
            rgb_rgba[inside, ch_i] = (np.power(scaled, 0.85) * 255.0).astype(np.uint8)
            rgb_rgba[inside, 3] = 255
    layers["RGB"] = encode_rgba_png(rgb_rgba)

    # 2. Smooth 10-stop bicubic heatmaps for NDVI, NDRE, NDMI, NDWI
    for name, ramp in INDEX_COLOR_RAMPS.items():
        xp = np.linspace(0.0, 1.0, num=len(ramp), dtype=np.float32)
        src_arr = np.where(ref_mask, idx[name][pass_t], np.nan).astype(np.float32)
        invalid = ~np.isfinite(src_arr)
        rgba = np.zeros((dst_h, dst_w, 4), dtype=np.uint8)

        if not np.all(invalid) and np.any(inside):
            _, nearest_idx = distance_transform_edt(invalid, return_indices=True)
            filled_src = src_arr[tuple(nearest_idx)]

            dst_arr = np.zeros((dst_h, dst_w), dtype=np.float32)
            reproject(
                source=filled_src,
                destination=dst_arr,
                src_transform=src_transform,
                src_crs=src_crs,
                dst_transform=dst_transform,
                dst_crs=dst_crs,
                resampling=Resampling.cubic,
            )

            vals = dst_arr[inside]
            vmin = float(np.percentile(vals, 2))
            vmax = float(np.percentile(vals, 98))
            if vmax - vmin < 0.12:
                mid = 0.5 * (vmin + vmax)
                vmin, vmax = mid - 0.06, mid + 0.06

            norm = np.clip((vals - vmin) / max(vmax - vmin, 1e-5), 0.0, 1.0)
            rgba[inside, 0] = np.interp(norm, xp, [c[0] for c in ramp]).astype(np.uint8)
            rgba[inside, 1] = np.interp(norm, xp, [c[1] for c in ramp]).astype(np.uint8)
            rgba[inside, 2] = np.interp(norm, xp, [c[2] for c in ramp]).astype(np.uint8)
            rgba[inside, 3] = 230

            if np.any(is_cloud_hi):
                rgba[is_cloud_hi] = CLOUD_PIXEL_RGBA

            ranges[name] = [round(vmin, 2), round(vmax, 2)]

            sub_vals = np.round(dst_arr[np.ix_(row_idx, col_idx)], 2)
            probe_grids[name] = [
                [
                    "CLOUD"
                    if (probe_inside[r, c] and probe_cloudy[r, c])
                    else (float(sub_vals[r, c]) if probe_inside[r, c] else None)
                    for c in range(probe_w)
                ]
                for r in range(probe_h)
            ]
        else:
            ranges[name] = [0.0, 1.0]
            probe_grids[name] = []

        layers[name] = encode_rgba_png(rgba)

    return {
        "bounds": leaflet_bounds,
        "layers": layers,
        "ranges": ranges,
        "probe_grids": probe_grids,
    }