export function classifyPixelCover(primaryKey, primaryVal, ndviVal) {
  if (primaryKey === "NDRE" && typeof primaryVal === "number") {
    if (primaryVal >= 0.48) return { key: "dense", label: "Dense vegetation" };
    if (primaryVal >= 0.30) return { key: "moderate", label: "Moderate vegetation" };
    if (primaryVal >= 0.15) return { key: "sparse", label: "Sparse vegetation" };
    return { key: "open", label: "Open soil" };
  }

  const refVal =
    primaryKey === "NDVI" || primaryKey === "stress"
      ? primaryVal
      : typeof ndviVal === "number"
      ? ndviVal
      : primaryVal;

  if (typeof refVal !== "number") {
    return { key: "open", label: "Open soil" };
  }

  if (primaryKey === "NDMI" && typeof ndviVal !== "number") {
    if (refVal >= 0.25) return { key: "dense", label: "Dense vegetation" };
    if (refVal >= 0.05) return { key: "moderate", label: "Moderate vegetation" };
    if (refVal >= -0.15) return { key: "sparse", label: "Sparse vegetation" };
    return { key: "open", label: "Open soil" };
  }

  if (primaryKey === "NDWI" && typeof ndviVal !== "number") {
    if (refVal >= 0.05) return { key: "dense", label: "Dense vegetation" };
    if (refVal >= -0.15) return { key: "moderate", label: "Moderate vegetation" };
    if (refVal >= -0.35) return { key: "sparse", label: "Sparse vegetation" };
    return { key: "open", label: "Open soil" };
  }

  if (refVal >= 0.55) return { key: "dense", label: "Dense vegetation" };
  if (refVal >= 0.35) return { key: "moderate", label: "Moderate vegetation" };
  if (refVal >= 0.18) return { key: "sparse", label: "Sparse vegetation" };
  return { key: "open", label: "Open soil" };
}

export function extractSensorPins(pass, analysis) {
  if (!pass && !analysis) return [];
  const direct = pass?.sensor_placements || analysis?.sensor_placements;
  if (Array.isArray(direct) && direct.length > 0) return direct;

  const features = pass?.stress_zones_geojson?.features || [];
  return features
    .map((feat, idx) => {
      const p = feat?.properties || {};
      const ring = feat?.geometry?.coordinates?.[0];
      if (!Array.isArray(ring) || ring.length === 0) return null;
      const pts = ring.length > 1 ? ring.slice(0, -1) : ring;
      const lng = Number((pts.reduce((s, c) => s + c[0], 0) / pts.length).toFixed(6));
      const lat = Number((pts.reduce((s, c) => s + c[1], 0) / pts.length).toFixed(6));
      return {
        sensor_id: `LG-IOT-${idx + 1}`,
        patch_id: p.patch_id ?? idx + 1,
        severity: p.zone || "watch",
        infection_risk_pct: p.max_risk_pct ?? 0,
        area_m2: p.area_m2 ?? 0,
        primary_driver: p.primary_driver || "Spectral Anomaly",
        lat,
        lng,
      };
    })
    .filter(Boolean);
}