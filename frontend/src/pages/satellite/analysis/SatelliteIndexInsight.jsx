import { INDEX_CARDS } from "../../../constants/indices";

export default function SatelliteIndexInsight({ activeLayer, isRalstoniaRun }) {
  const detail = INDEX_CARDS.find((card) => card.key === activeLayer);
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
      <p className="info__label">{activeLayer} · How this number is calculated</p>
      <p className="info__formula">{detail.formula}</p>
      <p className="info__text">{detail.insight}</p>
    </section>
  );
}
