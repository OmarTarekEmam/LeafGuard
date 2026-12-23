import { useMemo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Layers,
  Pencil,
  Plus,
  Sun,
} from "lucide-react";
import FieldAnalysisControls from "../../components/controls/FieldAnalysisControls";
import AnalysisGuideButton from "../../components/controls/AnalysisGuideButton";
import { CANOPY_GUIDE } from "../../constants/analysisGuides";
import IotSensorPlacementBar from "../../components/map/IotSensorPlacementBar";
import FieldBoundaryMap from "../../components/map/FieldBoundaryMap";
import SatelliteIndexInsight from "./analysis/SatelliteIndexInsight";
import SatelliteIndicesGrid from "./analysis/SatelliteIndicesGrid";
import SatellitePassTimeline from "./analysis/SatellitePassTimeline";
import SatelliteTopbar from "./SatelliteTopbar";
import { computeNextPassFromTimeline } from "../../utils/dateUtils";
import { extractSensorPins } from "../../utils/spectralUtils";
import { fieldFreshness } from "../../utils/fieldFreshness";

export default function SatellitePage({
  field,
  ui,
  analysisState,
  actions,
  timelineRef,
  onBrowseFields,
  onCreateField,
}) {
  const {
    activePass,
    data: analysis,
  } = analysisState;
  const isRalstoniaRun = analysis?.active_model_mode === "ralstonia_ml";
  const latestClear = analysis
    ? [...(analysis.passes || [])].reverse().find((pass) => !pass.is_cloudy)?.date
    : field.latestClearPassDate;
  const freshness = fieldFreshness(latestClear);
  const isCloudyPass = Boolean(activePass?.is_cloudy);
  const cloudPctValue = activePass?.cloud_pct ?? 0;
  const canopyZones = activePass?.stress_zones_geojson?.features || [];
  const watchCount = canopyZones.filter((zone) => zone.properties?.zone === "watch").length;
  const stressedCount = canopyZones.filter((zone) => zone.properties?.zone === "stressed").length;
  const nextImageDate = useMemo(
    () => computeNextPassFromTimeline(analysis?.timeline, analysis?.next_expected_pass_date),
    [analysis]
  );
  const resolvedSensorPins = useMemo(
    () => (isRalstoniaRun ? extractSensorPins(activePass, analysis) : []),
    [isRalstoniaRun, activePass, analysis]
  );
  const {
    activeLayer,
    checkingModel,
    drawTool,
    error,
    focusTarget,
    fitTrigger,
    isEditing,
    loading,
    opacity,
    ralstoniaModelAvailable,
    selectedModel,
    showClouds,
    showZoneOverlay,
    zoomTrigger,
  } = ui;

  if (!field.id) {
    return (
      <section className="satellite-empty view-enter">
        <span className="empty__icon"><Layers size={24} /></span>
        <p className="eyebrow">SATELLITE MONITORING</p>
        <h1 className="page-head__title">Choose a field to get started</h1>
        <p className="satellite-empty__text">
          Select one of your saved potato fields, or create a new boundary to view satellite indices,
          pass history, cloud cover, and canopy analysis.
        </p>
        <div className="satellite-empty__actions">
          <button type="button" className="btn btn--primary" onClick={onBrowseFields}>
            Browse my fields
          </button>
          <button type="button" className="btn btn--light" onClick={onCreateField}>
            <Plus size={16} /> Create a field
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="satellite-dashboard">
      <SatelliteTopbar liveAreaHa={field.areaHa} activePass={activePass} fieldName={field.name} />
      {freshness.stale && !isEditing && (
        <aside className="field-freshness-warning" role="status">
          <AlertTriangle size={20} aria-hidden="true" />
          <div>
            <strong>Field imagery needs an update</strong>
            <p>{freshness.message} Run analysis to check for newer satellite passes.</p>
          </div>
          <button type="button" className="btn btn--light" disabled={loading} onClick={actions.onAnalyze}>
            {loading ? "Checking…" : "Update analysis"}
          </button>
        </aside>
      )}

      <FieldAnalysisControls
        mode={isEditing ? "edit" : "satellite"}
        geometry={field.geometry}
        drawTool={drawTool}
        setDrawTool={actions.setDrawTool}
        onClearField={actions.onClearField}
        coordsText={field.coordsText}
        onCoordsChange={actions.onCoordsChange}
        onApplyCoords={actions.onApplyCoords}
        fieldName={field.name}
        setFieldName={actions.setFieldName}
        plantingDate={field.plantingDate}
        setPlantingDate={actions.setPlantingDate}
        loading={loading}
        onAnalyze={actions.onAnalyze}
        onSaveField={actions.onSaveField}
        onCancel={actions.onCancel}
        selectedModel={selectedModel}
        setSelectedModel={actions.setSelectedModel}
        ralstoniaModelAvailable={ralstoniaModelAvailable}
        checkingModel={checkingModel}
        onRefreshModel={actions.onRefreshModel}
        error={error}
      />

      <section className="map-section">
        <div className="section-header">
          <div className="header-left-group">
            <h2>{field.name || "Analyzed Field"}</h2>
            {!isEditing ? (
              <button
                type="button"
                className="edit-field-action"
                onClick={actions.onStartEditing}
                disabled={loading}
              >
                <Pencil size={14} /> Edit field
              </button>
            ) : (
              <span className="edit-status">Editing · save or cancel your changes</span>
            )}
            {activePass && (
              <>
                <span
                  className={`sky-badge ${
                    isCloudyPass
                      ? "sky-cloudy"
                      : cloudPctValue > 0
                      ? "sky-partial"
                      : "sky-clear"
                  }`}
                >
                  {isCloudyPass ? (
                    <>
                      <Cloud size={14} /> Cloud ({cloudPctValue}%)
                    </>
                  ) : cloudPctValue > 0 ? (
                    <>
                      <Cloud size={14} /> Partly Cloudy ({cloudPctValue}%)
                    </>
                  ) : (
                    <>
                      <Sun size={14} /> Clear Sky (0% Cloud)
                    </>
                  )}
                </span>

                <button
                  type="button"
                  className={`cloud-toggle-btn ${showClouds ? "on" : "off"}`}
                  onClick={() => actions.setShowClouds((value) => !value)}
                  title="Turn cloud mask overlay on or off"
                >
                  <Cloud size={14} />
                  <span>Clouds: {showClouds ? "ON" : "OFF"}</span>
                </button>

                {activePass?.stress_zones_geojson?.features?.length > 0 && (
                  <button
                    type="button"
                    className={`cloud-toggle-btn ${showZoneOverlay ? "on" : "off"}`}
                    onClick={() => actions.setShowZoneOverlay((value) => !value)}
                    title={
                      isRalstoniaRun
                        ? "Show or hide predicted Ralstonia infected polygons"
                        : "Show or hide general canopy anomaly polygons"
                    }
                  >
                    <Layers size={14} />
                    <span>
                      {isRalstoniaRun ? "Infected Zones" : "Anomaly Zones"}:{" "}
                      {showZoneOverlay ? "ON" : "OFF"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  className={`layer-pill ${activeLayer === "stress" ? "active" : ""}`}
                  onClick={() =>
                    actions.setActiveLayer((previous) => (
                      previous === "stress" ? "NDVI" : "stress"
                    ))
                  }
                >
                  <Layers size={14} />
                  {activeLayer === "stress"
                    ? `Viewing: ${activePass.date} ${isRalstoniaRun ? "Infected Zones" : "Canopy Zones"} (Click for NDVI)`
                    : `Viewing: ${activeLayer} Heatmap (Click for ${isRalstoniaRun ? "Infected Zones" : "Canopy Zones"})`}
                </button>
              </>
            )}
          </div>

          {activePass && (
            <div className={`risk-badge status-${activePass.ralstonia_summary.status}`}>
              {isCloudyPass ? (
                <>
                  <Cloud size={15} />
                  <span>
                    Cloudy Pass: <strong>{cloudPctValue}%</strong> cloud cover
                  </span>
                </>
              ) : isRalstoniaRun ? (
                <>
                  {activePass.ralstonia_summary.status === "normal" ? (
                    <CheckCircle2 size={15} />
                  ) : (
                    <AlertTriangle size={15} />
                  )}
                  <span>
                    Ralstonia Infection Risk:{" "}
                    <strong>{activePass.ralstonia_summary.max_focal_risk_pct}%</strong> (
                    {resolvedSensorPins.length} IoT sensor {resolvedSensorPins.length === 1 ? "site" : "sites"})
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} />
                  <span>
                    Canopy Variance:{" "}
                    <strong>{activePass.ralstonia_summary.max_focal_risk_pct}%</strong> (
                    {activePass.ralstonia_summary.affected_area_pct}% area)
                  </span>
                  <AnalysisGuideButton label="Canopy Variance" guide={CANOPY_GUIDE} />
                </>
              )}
            </div>
          )}
        </div>

        {activePass && !isRalstoniaRun && !isCloudyPass && (
          <div className="canopy-reading">
            <div>
              <strong>Canopy stress screening</strong>
              <p>
                This pass has {watchCount} watch {watchCount === 1 ? "patch" : "patches"} and{" "}
                {stressedCount} stressed {stressedCount === 1 ? "patch" : "patches"}.
                {stressedCount > 0 ? " Prioritize the red patches for inspection." : " Review any yellow patches for changes."}
              </p>
              <p>{CANOPY_GUIDE.reading} {CANOPY_GUIDE.caution}</p>
            </div>
          </div>
        )}

        {isRalstoniaRun && (
          <IotSensorPlacementBar
            sensorPins={resolvedSensorPins}
            onSelectPin={(pin) => actions.setFocusTarget({
              lat: pin.lat,
              lng: pin.lng,
              ts: Date.now(),
            })}
          />
        )}

        <FieldBoundaryMap
          geometry={field.geometry}
          onGeometryChange={actions.onGeometryChange}
          onLiveAreaChange={actions.onLiveAreaChange}
          onClearField={actions.onClearField}
          drawTool={drawTool}
          setDrawTool={actions.setDrawTool}
          fitTrigger={fitTrigger}
          setFitTrigger={actions.setFitTrigger}
          zoomTrigger={zoomTrigger}
          setZoomTrigger={actions.setZoomTrigger}
          focusTarget={focusTarget}
          focusBounds={null}
          showFocusTarget={false}
          geometryToolsEnabled={isEditing}
          activePass={activePass}
          activeLayer={activeLayer}
          opacity={opacity}
          setOpacity={actions.setOpacity}
          showClouds={showClouds}
          showZoneOverlay={showZoneOverlay}
          isRalstoniaRun={isRalstoniaRun}
          sensorPins={resolvedSensorPins}
          analysis={analysis}
          onDownloadLayer={actions.onDownloadLayer}
        />

        <SatellitePassTimeline
          analysis={analysis}
          activePass={activePass}
          plantingDate={field.plantingDate}
          nextImageDate={nextImageDate}
          onSelectPassDate={actions.setSelectedPassDate}
          timelineRef={timelineRef}
        />
      </section>

      <section className="satellite-index-section" aria-label="Satellite indices">
        <SatelliteIndicesGrid
          activePass={activePass}
          passes={analysis?.passes || []}
          activeLayer={activeLayer}
          isCloudyPass={isCloudyPass}
          showClouds={showClouds}
          cloudPctValue={cloudPctValue}
          isRalstoniaRun={isRalstoniaRun}
          onToggleLayer={actions.onToggleLayer}
        />
        {activePass && (
          <SatelliteIndexInsight activeLayer={activeLayer} isRalstoniaRun={isRalstoniaRun} />
        )}
      </section>
    </div>
  );
}
