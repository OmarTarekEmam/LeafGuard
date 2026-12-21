const INDEX_DETAILS = {
  NDVI: {
    formula: "(B8 − B4) / (B8 + B4)",
    description: "General plant greenness. Low values can indicate weak or sparse leaves.",
  },
  NDMI: {
    formula: "(B8 − B11) / (B8 + B11)",
    description: "Leaf moisture. Low values can indicate that the crop is short of water.",
  },
  NDRE: {
    formula: "(B8 − B5) / (B8 + B5)",
    description: "Chlorophyll and nitrogen response. Low values can indicate early canopy stress.",
  },
  NDWI: {
    formula: "(B3 − B8) / (B3 + B8)",
    description: "Surface water response. Higher values can indicate wet or flooded ground.",
  },
};

export default function SatelliteIndexInsight({ activeLayer, isRalstoniaRun }) {
  const detail = INDEX_DETAILS[activeLayer];
  if (!detail) {
    return (
      <section className="panel satellite-insight">
        <p className="info__label">What it shows</p>
        <p className="info__formula">{isRalstoniaRun ? "Infection risk zones" : "Canopy anomaly zones"}</p>
        <p className="info__text">
          {isRalstoniaRun
            ? "Predicted infected areas are highlighted from the selected analysis pass."
            : "Areas with unusual canopy spectral response are highlighted for inspection."}
        </p>
      </section>
    );
  }

  return (
    <section className="panel satellite-insight">
      <p className="info__label">{activeLayer} · What it tells you</p>
      <p className="info__formula">{detail.formula}</p>
      <p className="info__text">{detail.description}</p>
    </section>
  );
}
