import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Cloud, Layers, Sun } from "lucide-react";
import "leaflet/dist/leaflet.css";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import "./App.css";

import { analyzeField, fetchModelStatus } from "./services/fieldApi";
import { computeAreaHectares, parseCoordinateInput } from "./utils/geoUtils";
import { computeNextPassFromTimeline } from "./utils/dateUtils";
import { extractSensorPins } from "./utils/spectralUtils";

import Sidebar from "./components/layout/Sidebar";
import Topbar from "./components/layout/Topbar";
import FieldControls from "./components/controls/FieldControls";
import IotPlacementBar from "./components/map/IotPlacementBar";
import FieldMap from "./components/map/FieldMap";
import PassTimeline from "./components/analysis/PassTimeline";
import IndicesGrid from "./components/analysis/IndicesGrid";

export default function App() {
  const timelineRef = useRef(null);

  const [geometry, setGeometry] = useState(null);
  const [liveAreaHa, setLiveAreaHa] = useState(0);
  const [coordsText, setCoordsText] = useState("");
  const [plantingDate, setPlantingDate] = useState("2026-09-25");

  const [drawTool, setDrawTool] = useState(null);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [zoomTrigger, setZoomTrigger] = useState(0);
  const [focusTarget, setFocusTarget] = useState(null);

  const [activeLayer, setActiveLayer] = useState("NDVI");
  const [opacity, setOpacity] = useState(0.88);
  const [showClouds, setShowClouds] = useState(true);
  const [showZoneOverlay, setShowZoneOverlay] = useState(false);
  const [selectedPassDate, setSelectedPassDate] = useState(null);

  const [selectedModel, setSelectedModel] = useState("spectral_indices");
  const [ralstoniaModelAvailable, setRalstoniaModelAvailable] = useState(false);
  const [checkingModel, setCheckingModel] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const analysisRequestVersionRef = useRef(0);

  const invalidateAnalysis = useCallback(() => {
    analysisRequestVersionRef.current += 1;
    setAnalysis(null);
    setSelectedPassDate(null);
    setShowZoneOverlay(false);
    setActiveLayer("NDVI");
    setLoading(false);
    setError("");
  }, []);

  const refreshModelAvailability = useCallback(async () => {
    setCheckingModel(true);
    try {
      const data = await fetchModelStatus();
      const available = Boolean(data.ralstonia_model_available ?? data.model_loaded);
      setRalstoniaModelAvailable(available);
      if (!available) setSelectedModel("spectral_indices");
    } catch {
      // Backend still starting
    } finally {
      setCheckingModel(false);
    }
  }, []);

  useEffect(() => {
    refreshModelAvailability();
  }, [refreshModelAvailability]);

  const activePass = useMemo(() => {
    if (!analysis?.passes?.length) return null;
    if (selectedPassDate) {
      const found = analysis.passes.find((p) => p.date === selectedPassDate);
      if (found) return found;
    }
    return analysis.passes[analysis.passes.length - 1];
  }, [analysis, selectedPassDate]);

  const isRalstoniaRun = analysis?.active_model_mode === "ralstonia_ml";

  const sensorPins = useMemo(
    () => (isRalstoniaRun ? extractSensorPins(activePass, analysis) : []),
    [isRalstoniaRun, activePass, analysis]
  );

  const nextImageDate = useMemo(
    () => computeNextPassFromTimeline(analysis?.timeline, analysis?.next_expected_pass_date),
    [analysis]
  );

  const syncGeometry = useCallback((newGeom) => {
    invalidateAnalysis();
    setGeometry(newGeom);
    if (newGeom?.coordinates?.[0]) {
      const ring = newGeom.coordinates[0].slice(0, -1);
      const avgLat = ring.reduce((s, c) => s + c[1], 0) / ring.length;
      const avgLon = ring.reduce((s, c) => s + c[0], 0) / ring.length;
      setCoordsText(
        `${Math.abs(avgLat).toFixed(4)}° ${avgLat >= 0 ? "N" : "S"} ${Math.abs(avgLon).toFixed(4)}° ${avgLon >= 0 ? "E" : "W"}`
      );
      setLiveAreaHa(computeAreaHectares(newGeom));
    } else {
      setCoordsText("");
      setLiveAreaHa(0);
    }
  }, [invalidateAnalysis]);

  const handleClearField = () => {
    setDrawTool(null);
    invalidateAnalysis();
    setGeometry(null);
    setLiveAreaHa(0);
    setCoordsText("");
  };

  const handleCoordsChange = (val) => {
    setCoordsText(val);
    if (!val.trim()) {
      invalidateAnalysis();
      setGeometry(null);
      setLiveAreaHa(0);
      return;
    }
    const poly = parseCoordinateInput(val);
    if (poly) {
      invalidateAnalysis();
      setGeometry(poly);
      setLiveAreaHa(computeAreaHectares(poly));
      setFitTrigger((n) => n + 1);
    }
  };

  const handleApplyCoords = () => {
    const poly = parseCoordinateInput(coordsText);
    if (!poly) {
      setError("Enter coordinates like 31.0436° N 30.4870° E or min_lon, min_lat, max_lon, max_lat");
      return;
    }
    invalidateAnalysis();
    setGeometry(poly);
    setLiveAreaHa(computeAreaHectares(poly));
    setFitTrigger((n) => n + 1);
  };

  const handleAnalyze = async () => {
    if (!geometry) {
      setError("Draw a polygon on the map or enter coordinates (e.g. 31.0436° N 30.4870° E) first.");
      return;
    }
    setDrawTool(null);
    setError("");
    setLoading(true);
    const requestVersion = ++analysisRequestVersionRef.current;
    const geometryToAnalyze = geometry;
    try {
      const data = await analyzeField({
        field_name: "Selected Field",
        geometry: geometryToAnalyze,
        crop_type: "potato",
        planting_date: plantingDate,
        model_mode: selectedModel,
      });

      if (requestVersion !== analysisRequestVersionRef.current) return;

      setAnalysis({
        ...data,
        active_model_mode: data.active_model_mode || selectedModel,
      });
      setSelectedPassDate(data.latest_pass_date);
      setActiveLayer("NDVI");
      setShowZoneOverlay(false);
      setFitTrigger((n) => n + 1);

      setTimeout(() => {
        if (timelineRef.current) {
          timelineRef.current.scrollLeft = timelineRef.current.scrollWidth;
        }
      }, 100);
    } catch (err) {
      if (requestVersion === analysisRequestVersionRef.current) {
        setError(err.message || "Could not connect to LeafGuard backend.");
      }
    } finally {
      if (requestVersion === analysisRequestVersionRef.current) {
        setLoading(false);
      }
    }
  };

  const handleDownloadLayer = () => {
    if (!activePass) return;
    const url =
      activeLayer === "stress"
        ? activePass.index_overlays?.layers?.RGB
        : activePass.index_overlays?.layers?.[activeLayer];
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `LeafGuard_${activePass.date}_${activeLayer}.png`;
    a.click();
  };

  const toggleIndexLayer = (key) => {
    if (!activePass) return;
    setActiveLayer((prev) => (prev === key ? "stress" : key));
  };

  const isCloudyPass = Boolean(activePass?.is_cloudy);
  const cloudPctValue = activePass?.cloud_pct ?? 0;

  return (
    <div className="app-shell">
      <Sidebar />

      <main className="main-content">
        <Topbar liveAreaHa={liveAreaHa} activePass={activePass} />

        <FieldControls
          geometry={geometry}
          drawTool={drawTool}
          setDrawTool={setDrawTool}
          onClearField={handleClearField}
          coordsText={coordsText}
          onCoordsChange={handleCoordsChange}
          onApplyCoords={handleApplyCoords}
          plantingDate={plantingDate}
          setPlantingDate={setPlantingDate}
          loading={loading}
          onAnalyze={handleAnalyze}
          selectedModel={selectedModel}
          setSelectedModel={setSelectedModel}
          ralstoniaModelAvailable={ralstoniaModelAvailable}
          checkingModel={checkingModel}
          onRefreshModel={refreshModelAvailability}
          error={error}
        />

        <section className="map-section">
          <div className="section-header">
            <div className="header-left-group">
              <h2>Analyzed Field</h2>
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
                    onClick={() => setShowClouds((c) => !c)}
                    title="Turn cloud mask overlay on or off"
                  >
                    <Cloud size={14} />
                    <span>Clouds: {showClouds ? "ON" : "OFF"}</span>
                  </button>

                  {activePass?.stress_zones_geojson?.features?.length > 0 && (
                    <button
                      type="button"
                      className={`cloud-toggle-btn ${showZoneOverlay ? "on" : "off"}`}
                      onClick={() => setShowZoneOverlay((v) => !v)}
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
                      setActiveLayer((prev) => (prev === "stress" ? "NDVI" : "stress"))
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
                {isCloudyPass && showClouds ? (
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
                      {sensorPins.length} IoT sensor {sensorPins.length === 1 ? "site" : "sites"})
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
                  </>
                )}
              </div>
            )}
          </div>

          {isRalstoniaRun && (
            <IotPlacementBar
              sensorPins={sensorPins}
              onSelectPin={(pin) => setFocusTarget({ lat: pin.lat, lng: pin.lng, ts: Date.now() })}
            />
          )}

          <FieldMap
            geometry={geometry}
            onGeometryChange={syncGeometry}
            onLiveAreaChange={setLiveAreaHa}
            onClearField={handleClearField}
            drawTool={drawTool}
            setDrawTool={setDrawTool}
            fitTrigger={fitTrigger}
            setFitTrigger={setFitTrigger}
            zoomTrigger={zoomTrigger}
            setZoomTrigger={setZoomTrigger}
            focusTarget={focusTarget}
            activePass={activePass}
            activeLayer={activeLayer}
            opacity={opacity}
            setOpacity={setOpacity}
            showClouds={showClouds}
            showZoneOverlay={showZoneOverlay}
            isRalstoniaRun={isRalstoniaRun}
            sensorPins={sensorPins}
            analysis={analysis}
            onDownloadLayer={handleDownloadLayer}
          />

          <PassTimeline
            analysis={analysis}
            activePass={activePass}
            plantingDate={plantingDate}
            nextImageDate={nextImageDate}
            onSelectPassDate={setSelectedPassDate}
            timelineRef={timelineRef}
          />
        </section>

        <IndicesGrid
          activePass={activePass}
          activeLayer={activeLayer}
          isCloudyPass={isCloudyPass}
          showClouds={showClouds}
          cloudPctValue={cloudPctValue}
          isRalstoniaRun={isRalstoniaRun}
          onToggleLayer={toggleIndexLayer}
        />
      </main>
    </div>
  );
}