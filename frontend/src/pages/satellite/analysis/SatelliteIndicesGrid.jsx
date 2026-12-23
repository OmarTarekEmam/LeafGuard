import { INDEX_CARDS } from "../../../constants/indices";
import { INDEX_GUIDES } from "../../../constants/analysisGuides";
import AnalysisGuideButton from "../../../components/controls/AnalysisGuideButton";

export default function SatelliteIndicesGrid({
  activePass,
  passes,
  activeLayer,
  isCloudyPass,
  showClouds,
  cloudPctValue,
  isRalstoniaRun,
  onToggleLayer,
}) {
  return (
    <section className="indices-grid">
      {INDEX_CARDS.map(({ key, label, formula, desc }) => {
        const val = activePass?.indices?.[key];
        const isActive = activeLayer === key;
        const maskedByCloud = isCloudyPass && showClouds;
        const previousPass = !isCloudyPass && Number.isFinite(val)
          ? passes
              .filter((pass) => !pass.is_cloudy && pass.date < activePass.date && Number.isFinite(pass.indices?.[key]))
              .sort((a, b) => b.date.localeCompare(a.date))[0]
          : null;
        const change = previousPass ? val - previousPass.indices[key] : null;

        return (
          <article key={key} className="index-card-shell">
          <button
            type="button"
            disabled={!activePass || maskedByCloud}
            onClick={() => onToggleLayer(key)}
            title={
              activePass && !maskedByCloud
                ? isActive
                  ? isRalstoniaRun
                    ? "Show infected zones"
                    : "Show canopy anomaly zones"
                  : "Show this index on the map"
                : undefined
            }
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
            {change !== null && (
              <div className="index-change">
                <strong>{change > 0 ? "+" : ""}{change.toFixed(3)}</strong>
                <span> vs clear pass {previousPass.date}</span>
              </div>
            )}
            <div className="index-desc">
              {maskedByCloud ? (
                <span>{cloudPctValue}% cloud cover over the field. This index is hidden until the pass is clear.</span>
              ) : (
                <>
                  <span className="index-formula">{formula}</span>
                  <span>{desc}</span>
                </>
              )}
            </div>
          </button>
          <AnalysisGuideButton
            label={key}
            guide={{
              ...INDEX_GUIDES[key],
              formula,
              steps: [
                `Read the aligned Sentinel-2 bands. ${INDEX_GUIDES[key].bands}`,
                "For each clear pixel inside the field, subtract the second band from the first and divide by their sum. Values with a near-zero denominator are excluded. Results are clipped to −1 to 1.",
                "Use scene classification to retain classes 4–7. Cloud, cloud shadow, snow, and other excluded classes do not contribute to the field average.",
                "Average the valid pixel values for this pass and round to three decimals. The map shows spatial variation across the field.",
                "The change shown on the card subtracts the previous clear pass’s field average from the selected pass’s average. It appears when both passes have a value.",
                "The heatmap uses the 2nd and 98th percentiles of the resampled field values for its color range. A narrow range is expanded to at least 0.12.",
              ],
              caution: "Colors are relative to this pass’s range. Check the legend and compare values across dates before interpreting a color as stress.",
            }}
          />
          </article>
        );
      })}
    </section>
  );
}
