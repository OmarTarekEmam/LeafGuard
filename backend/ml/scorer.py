from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

MODEL_PATH = Path(__file__).resolve().parent / "leafguard_iso_forest.joblib"
FEATURE_COLS = [
    "NDVI", "NDRE", "NDMI", "NDWI",
    "NDVI_z", "NDRE_z", "NDMI_z", "NDWI_z",
    "NDVI_delta", "NDRE_delta", "NDMI_delta", "NDWI_delta",
]

_CACHED_MODEL: Any = None
_CACHED_MTIME: float | None = None


def _get_iso_model() -> Any:
    """Load or hot-reload leafguard_iso_forest.joblib whenever the file appears or changes."""
    global _CACHED_MODEL, _CACHED_MTIME

    if not MODEL_PATH.exists():
        _CACHED_MODEL = None
        _CACHED_MTIME = None
        return None

    try:
        mtime = MODEL_PATH.stat().st_mtime
        if _CACHED_MODEL is None or _CACHED_MTIME != mtime:
            artifact = joblib.load(MODEL_PATH)
            _CACHED_MODEL = (
                artifact["model"]
                if isinstance(artifact, dict) and "model" in artifact
                else artifact
            )
            _CACHED_MTIME = mtime
        return _CACHED_MODEL
    except Exception:
        return None


def get_model_status() -> dict[str, Any]:
    """Report whether the trained potato Ralstonia .joblib model is available."""
    model = _get_iso_model()
    return {
        "ralstonia_model_available": model is not None,
        "model_file": MODEL_PATH.name,
        "estimator": type(model).__name__ if model is not None else None,
    }


def score_pixel_passes(
    features_df: pd.DataFrame,
    requested_mode: str = "spectral_indices",
) -> tuple[pd.DataFrame, str]:
    """
    - 'spectral_indices': Pure within-field canopy vigor/moisture anomaly screening (no Ralstonia claim).
    - 'ralstonia_ml': Uses trained leafguard_iso_forest.joblib to locate potato Ralstonia infection & IoT sites.
    """
    df = features_df.copy()

    vigor_deficit = np.clip(-df["NDVI_z"].to_numpy() / 2.5, 0.0, 1.0)
    chloro_deficit = np.clip(-df["NDRE_z"].to_numpy() / 2.5, 0.0, 1.0)
    moisture_deficit = np.clip(-df["NDMI_z"].to_numpy() / 2.5, 0.0, 1.0)
    temporal_drop = np.clip(
        (-df["NDVI_delta"].to_numpy() - df["NDMI_delta"].to_numpy()) / 0.25,
        0.0,
        1.0,
    )

    spectral_anomaly = (
        0.35 * vigor_deficit
        + 0.30 * moisture_deficit
        + 0.20 * chloro_deficit
        + 0.15 * temporal_drop
    )

    driver_matrix = np.vstack([vigor_deficit, chloro_deficit, moisture_deficit])
    driver_names = np.array([
        "Canopy Vigor (NDVI)",
        "Chlorophyll Drop (NDRE)",
        "Moisture Deficit (NDMI)",
    ])
    df["primary_driver"] = driver_names[np.argmax(driver_matrix, axis=0)]

    if requested_mode == "ralstonia_ml":
        iso_model = _get_iso_model()
        if iso_model is None:
            raise ValueError(
                "Potato Ralstonia model (leafguard_iso_forest.joblib) is not available in backend/ml/."
            )

        n_expected = getattr(iso_model, "n_features_in_", len(FEATURE_COLS))
        use_cols = FEATURE_COLS[:n_expected]
        X = df[use_cols].fillna(0.0).to_numpy(dtype=np.float32)

        if hasattr(iso_model, "predict_proba"):
            ml_score = np.clip(iso_model.predict_proba(X)[:, -1], 0.0, 1.0)
        else:
            raw_decision = iso_model.decision_function(X)
            ml_score = np.clip(0.5 - raw_decision, 0.0, 1.0)

        is_potato = (df["crop_type"] == "potato").to_numpy()
        dap = df["dap"].to_numpy()
        pheno_weight = np.where(is_potato & (dap < 20), 0.35, 1.0)

        combined = (0.70 * ml_score + 0.30 * spectral_anomaly) * pheno_weight
        score_pct = np.round(np.clip(combined * 100.0, 0.0, 100.0), 1)
        df["ralstonia_pct"] = score_pct
        df["zone"] = np.where(
            score_pct >= 60.0,
            "infected",
            np.where(score_pct >= 35.0, "watch", "normal"),
        )
        return df, "ralstonia_ml"

    # Default mode: general canopy stress screening (no disease diagnosis)
    anomaly_pct = np.round(np.clip(spectral_anomaly * 100.0, 0.0, 100.0), 1)
    df["ralstonia_pct"] = anomaly_pct
    df["zone"] = np.where(
        anomaly_pct >= 60.0,
        "stressed",
        np.where(anomaly_pct >= 35.0, "watch", "normal"),
    )
    return df, "spectral_indices"