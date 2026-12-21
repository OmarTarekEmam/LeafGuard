import { ChevronLeft, ChevronRight, Cloud } from "lucide-react";
import { formatLongDate, formatShortDate } from "../../../utils/dateUtils";

export default function SatellitePassTimeline({
  analysis,
  activePass,
  plantingDate,
  nextImageDate,
  onSelectPassDate,
  timelineRef,
}) {
  return (
    <div className="history-bar">
      <button
        type="button"
        className="hist-arrow"
        onClick={() => timelineRef.current?.scrollBy({ left: -240, behavior: "smooth" })}
        title="Earlier passes"
      >
        <ChevronLeft size={16} />
      </button>

      <div className="hist-track" ref={timelineRef}>
        {!analysis?.timeline?.length ? (
          <span className="hist-placeholder">
            Sentinel-2 pass history from {formatLongDate(plantingDate)} to today will load here after clicking Analyze
          </span>
        ) : (
          analysis.timeline.map((item) => {
            const isSelected = activePass?.date === item.date;
            const hasPassData = analysis.passes?.some((p) => p.date === item.date);

            if (!item.is_clear) {
              return (
                <button
                  key={item.date}
                  type="button"
                  disabled={!hasPassData}
                  onClick={() => hasPassData && onSelectPassDate(item.date)}
                  className={`hist-date cloudy-item ${isSelected ? "selected" : ""}`}
                  title={`${item.date} — Cloud (${item.cloud_pct ?? 100}%)`}
                >
                  <span className="cloud-row">
                    <Cloud size={13} /> {formatShortDate(item.date)}
                  </span>
                  <small>
                    Cloud {item.cloud_pct !== undefined ? `${Math.round(item.cloud_pct)}%` : ""}
                  </small>
                </button>
              );
            }

            return (
              <button
                key={item.date}
                type="button"
                onClick={() => onSelectPassDate(item.date)}
                className={`hist-date ${isSelected ? "selected" : ""}`}
              >
                <span>{formatShortDate(item.date)}</span>
                <small>Clear</small>
              </button>
            );
          })
        )}
      </div>

      <button
        type="button"
        className="hist-arrow"
        onClick={() => timelineRef.current?.scrollBy({ left: 240, behavior: "smooth" })}
        title="Newer passes"
      >
        <ChevronRight size={16} />
      </button>

      {nextImageDate && (
        <div className="hist-next">
          <span>Next image</span>
          <strong>{formatLongDate(nextImageDate)}</strong>
        </div>
      )}
    </div>
  );
}