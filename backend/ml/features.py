from datetime import datetime
import numpy as np
import pandas as pd


def build_ralstonia_features(
    idx: dict[str, np.ndarray],
    ref_mask: np.ndarray,
    times: pd.DatetimeIndex,
    planting_date: str,
    crop_type: str = "potato",
    field_id: str = "field_1",
) -> pd.DataFrame:
    """Extract spatial Z-scores and temporal deltas per clear pixel pass."""
    rows, cols = np.nonzero(ref_mask)
    if len(rows) == 0 or len(times) == 0:
        return pd.DataFrame()

    plant_dt = datetime.strptime(planting_date, "%Y-%m-%d").date()
    records: list[pd.DataFrame] = []

    prev_vals: dict[str, np.ndarray] = {}
    for t_i, ts in enumerate(times):
        dap = max((ts.date() - plant_dt).days, 0)
        frame = pd.DataFrame({
            "field_id": field_id,
            "crop_type": crop_type,
            "pass_date": ts,
            "dap": dap,
            "row": rows,
            "col": cols,
        })

        for name in ("NDVI", "NDRE", "NDMI", "NDWI"):
            vals = idx[name][t_i][rows, cols].astype(np.float32)
            mean_val = float(np.nanmean(vals)) if np.any(np.isfinite(vals)) else 0.0
            std_val = float(np.nanstd(vals)) if np.any(np.isfinite(vals)) else 1.0
            std_val = max(std_val, 0.03)

            z_score = (vals - mean_val) / std_val
            delta = vals - prev_vals[name] if name in prev_vals else np.zeros_like(vals)

            frame[name] = vals
            frame[f"{name}_z"] = np.nan_to_num(z_score, nan=0.0)
            frame[f"{name}_delta"] = np.nan_to_num(delta, nan=0.0)
            prev_vals[name] = np.where(np.isfinite(vals), vals, prev_vals.get(name, mean_val))

        records.append(frame)

    return pd.concat(records, ignore_index=True)