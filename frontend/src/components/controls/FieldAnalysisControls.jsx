import {
  MapPin,
  Pentagon,
  Square,
  Edit3,
  Trash2,
  Sprout,
  Calendar,
  Play,
  Loader2,
  Cpu,
  Lock,
  Radio,
  RefreshCw,
} from "lucide-react";

export default function FieldAnalysisControls({
  geometry,
  drawTool,
  setDrawTool,
  onClearField,
  coordsText,
  onCoordsChange,
  onApplyCoords,
  plantingDate,
  setPlantingDate,
  loading,
  onAnalyze,
  selectedModel,
  setSelectedModel,
  ralstoniaModelAvailable,
  checkingModel,
  onRefreshModel,
  error,
  mode = "analysis",
  fieldName,
  setFieldName,
  onSaveField,
  onCancel,
}) {
  const canEditBoundary = mode !== "satellite";
  const isPersistingMode = mode === "create" || mode === "edit";

  return (
    <section className="controls-card">
      {canEditBoundary && (
        <div className="control-row">
          <div className="control-label">
            <MapPin size={16} />
            <span>{mode === "create" ? "Field Boundary" : "Edit Boundary"}</span>
          </div>
          <div className="field-selector-group">
            <button
              type="button"
              className={`mode-btn ${drawTool === "Polygon" ? "active" : ""}`}
              onClick={() => setDrawTool(drawTool === "Polygon" ? null : "Polygon")}
            >
              <Pentagon size={15} />
              Draw Polygon
            </button>
            <button
              type="button"
              className={`mode-btn ${drawTool === "Rectangle" ? "active" : ""}`}
              onClick={() => setDrawTool(drawTool === "Rectangle" ? null : "Rectangle")}
            >
              <Square size={15} />
              Draw Rectangle
            </button>
            {geometry && (
              <>
                <button
                  type="button"
                  className={`mode-btn ${drawTool === "Edit" ? "active" : ""}`}
                  onClick={() => setDrawTool(drawTool === "Edit" ? null : "Edit")}
                >
                  <Edit3 size={15} />
                  Edit Shape
                </button>
                <button
                  type="button"
                  className="mode-btn danger-btn"
                  onClick={onClearField}
                >
                  <Trash2 size={15} />
                  Clear
                </button>
              </>
            )}
            <span className="or-divider">or</span>
            <input
              type="text"
              className="text-input coords-input"
              value={coordsText}
              onChange={(e) => onCoordsChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") onApplyCoords();
              }}
              placeholder="e.g. 31.0436° N 30.4870° E"
              aria-label="Field coordinates"
            />
            <button type="button" className="mode-btn" onClick={onApplyCoords}>
              Go
            </button>
          </div>
        </div>
      )}

      <div className="control-row">
        <div className="control-label">
          <Sprout size={16} />
          <span>Plant Type</span>
        </div>
        <div className="inline-control">
          <span className="potato-locked-pill">
            <Sprout size={14} />
            Potato (Solanum tuberosum)
          </span>
          <span className="helper-note">
            Dedicated potato phenology &amp; Ralstonia baseline
          </span>
        </div>
      </div>

      {isPersistingMode && (
        <div className="control-row">
          <label className="control-label" htmlFor="field-name-input">
            <MapPin size={16} />
            <span>Field name</span>
          </label>
          <div className="inline-control">
            <input
              id="field-name-input"
              type="text"
              className="text-input field-name-input"
              value={fieldName}
              maxLength={40}
              onChange={(event) => setFieldName(event.target.value)}
              placeholder="Field name"
            />
          </div>
        </div>
      )}

      <div className="control-row">
        <div className="control-label">
          <Calendar size={16} />
          <span>Select Date Planted</span>
        </div>
        <div className="inline-control">
          {mode === "satellite" ? (
            <input type="date" className="date-input" value={plantingDate} disabled readOnly />
          ) : (
            <input
              type="date"
              className="date-input"
              value={plantingDate}
              max={new Date().toISOString().split("T")[0]}
              onChange={(e) => setPlantingDate(e.target.value)}
            />
          )}
          <span className="helper-note">
            {mode === "satellite"
              ? "Use Edit field to change the planting date"
              : "Compares four indices from planting date to latest pass"}
          </span>
        </div>
      </div>

      {mode === "analysis" || mode === "satellite" ? (
        <div className="analyze-row">
        <button
          type="button"
          className="analyze-btn"
          onClick={onAnalyze}
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 size={17} className="spin" />
              Analyzing Sentinel-2 Passes...
            </>
          ) : (
            <>
              <Play size={16} />
              Analyze
            </>
          )}
        </button>

        <div className="model-switcher" role="group" aria-label="Analysis Model">
          <button
            type="button"
            className={`model-choice ${selectedModel === "spectral_indices" ? "active" : ""}`}
            onClick={() => setSelectedModel("spectral_indices")}
            title="Default: Calculates NDVI, NDRE, NDMI, NDWI and general canopy stress areas (no Ralstonia claim)"
          >
            <Cpu size={14} />
            <span>Spectral Indices (Default)</span>
          </button>

          <button
            type="button"
            disabled={!ralstoniaModelAvailable}
            className={`model-choice ${selectedModel === "ralstonia_ml" ? "active is-ml" : ""} ${!ralstoniaModelAvailable ? "is-locked" : ""}`}
            onClick={() => ralstoniaModelAvailable && setSelectedModel("ralstonia_ml")}
            title={
              ralstoniaModelAvailable
                ? "Trained Potato Ralstonia Model: Detects infected zones & marks LeafGuard IoT sensor locations"
                : "Locked: Add trained leafguard_iso_forest.joblib to backend/ml/ to unlock Potato Ralstonia + IoT placement"
            }
          >
            {ralstoniaModelAvailable ? <Radio size={14} /> : <Lock size={13} />}
            <span>
              {ralstoniaModelAvailable
                ? "Potato Ralstonia + IoT (.joblib)"
                : "Ralstonia Model (No .joblib)"}
            </span>
          </button>

          <button
            type="button"
            className="model-refresh-btn"
            onClick={onRefreshModel}
            title="Re-check backend/ml/ for leafguard_iso_forest.joblib"
          >
            <RefreshCw size={13} className={checkingModel ? "spin" : ""} />
          </button>
        </div>
        </div>
      ) : (
        <div className="analyze-row field-save-row">
          <button
            type="button"
            className="analyze-btn"
            onClick={onSaveField}
            disabled={loading}
          >
            {mode === "create" ? "Done — view satellite" : "Save changes"}
          </button>
          <button type="button" className="mode-btn" onClick={onCancel}>
            Cancel
          </button>
        </div>
      )}

      {error && <div className="error-banner">{error}</div>}
    </section>
  );
}