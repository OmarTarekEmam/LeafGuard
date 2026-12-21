import { INDEX_CARDS } from "../../../constants/indices";

export default function SatelliteIndicesGrid({
  activePass,
  activeLayer,
  isCloudyPass,
  showClouds,
  cloudPctValue,
  isRalstoniaRun,
  onToggleLayer,
}) {
  return (
    <section className="indices-grid">
      {INDEX_CARDS.map(({ key, label, desc }) => {
        const val = activePass?.indices?.[key];
        const isActive = activeLayer === key;
        const maskedByCloud = isCloudyPass && showClouds;

        return (
          <button
            key={key}
            type="button"
            disabled={!activePass || maskedByCloud}
            onClick={() => onToggleLayer(key)}
            className={`index-card ${activePass && !maskedByCloud ? "clickable" : ""} ${
              isActive && !maskedByCloud ? "active-layer" : ""
            }`}
          >
            <div className="index-top">
              <span className="index-code">{key}</span>
              <span className="index-label">
                {maskedByCloud ? "Cloud" : isActive ? "On Map" : label}
              </span>
            </div>
            <div className="index-value">
              {maskedByCloud
                ? "Cloud"
                : val !== null && val !== undefined
                ? val.toFixed(3)
                : "—"}
            </div>
            <div className="index-desc">
              {maskedByCloud
                ? `${cloudPctValue}% cloud cover over field`
                : activePass
                ? isActive
                  ? isRalstoniaRun
                    ? "Click to view infected zones"
                    : "Click to view canopy anomaly zones"
                  : "Click to view smooth heatmap on map"
                : desc}
            </div>
          </button>
        );
      })}
    </section>
  );
}