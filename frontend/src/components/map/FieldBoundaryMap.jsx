import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  ImageOverlay,
  Polyline,
  CircleMarker,
  Popup,
} from "react-leaflet";
import * as L from "leaflet";
import {
  Pentagon,
  Square,
  Edit3,
  Trash2,
  Plus,
  Minus,
  Ruler,
  LocateFixed,
  Cloud,
  SlidersHorizontal,
  Download,
} from "lucide-react";
import { INDEX_CARDS } from "../../constants/indices";
import { formatLongDate } from "../../utils/dateUtils";
import FieldBoundaryController from "./FieldBoundaryController";

export default function FieldBoundaryMap({
  geometry,
  onGeometryChange,
  onLiveAreaChange,
  onClearField,
  drawTool,
  setDrawTool,
  fitTrigger,
  setFitTrigger,
  zoomTrigger,
  setZoomTrigger,
  focusTarget,
  focusBounds,
  showFocusTarget = false,
  geometryToolsEnabled = true,
  activePass,
  activeLayer,
  opacity,
  setOpacity,
  showClouds,
  showZoneOverlay,
  isRalstoniaRun,
  sensorPins,
  analysis,
  onDownloadLayer,
}) {
  const coordsTextRef = useRef(null);
  const probeChipRef = useRef(null);

  const [basemap, setBasemap] = useState("satellite");
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePts, setMeasurePts] = useState([]);
  const [scaleMeters, setScaleMeters] = useState(100);

  const activePassRef = useRef(activePass);
  const activeLayerRef = useRef(activeLayer);
  const showCloudsRef = useRef(showClouds);
  useLayoutEffect(() => {
    activePassRef.current = activePass;
    activeLayerRef.current = activeLayer;
    showCloudsRef.current = showClouds;
  }, [activePass, activeLayer, showClouds]);

  const handleMeasureClick = useCallback((pt) => {
    setMeasurePts((prev) => [...prev, pt]);
  }, []);

  const handleMeasureClear = useCallback(() => {
    setMeasureMode(false);
    setMeasurePts([]);
  }, []);

  const measuredDistanceM = useMemo(() => {
    if (measurePts.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < measurePts.length; i++) {
      total += L.latLng(measurePts[i - 1]).distanceTo(L.latLng(measurePts[i]));
    }
    return total;
  }, [measurePts]);

  const stressStyle = (feature) => {
    const z = feature?.properties?.zone;
    const isHigh = z === "infected" || z === "stressed";
    return {
      color: isHigh ? "#ef4444" : "#f59e0b",
      weight: 2.5,
      fillColor: isHigh ? "#ef4444" : "#f59e0b",
      fillOpacity: activeLayer === "stress" ? opacity * 0.55 : 0.25,
      dashArray: isHigh ? undefined : "5 5",
    };
  };

  const cloudZoneStyle = {
    color: "#e2e8f0",
    weight: 1.5,
    dashArray: "4 4",
    fillColor: "#f8fafc",
    fillOpacity: 0.45,
  };

  const onEachStressZone = (feature, layer) => {
    const p = feature.properties || {};
    if (isRalstoniaRun) {
      layer.bindPopup(
        `<strong>RALSTONIA ${p.zone?.toUpperCase()} ZONE</strong><br/>
         Infection Risk: <b>${p.max_risk_pct}%</b><br/>
         Mean Risk: ${p.mean_risk_pct}%<br/>
         Area: ${p.area_m2} m²<br/>
         Driver: ${p.primary_driver}<br/>
         <em>Deploy LeafGuard IoT node at pin</em>`
      );
    } else {
      layer.bindPopup(
        `<strong>CANOPY ${p.zone?.toUpperCase()} ZONE</strong><br/>
         Peak screening score: <b>${p.max_risk_pct}%</b><br/>
         Mean screening score: ${p.mean_risk_pct}%<br/>
         Area: ${p.area_m2} m²<br/>
         Main driver: ${p.primary_driver}<br/>
         <em>Inspect this area for possible canopy stress.</em>`
      );
    }
  };

  const activeIndexMeta = INDEX_CARDS.find((c) => c.key === activeLayer);
  const indexOverlayUrl =
    activeLayer !== "stress"
      ? activePass?.index_overlays?.layers?.[activeLayer]
      : null;
  const overlayBounds = activePass?.index_overlays?.bounds;
  const dynamicRange =
    activeLayer !== "stress"
      ? activePass?.index_overlays?.ranges?.[activeLayer]
      : null;

  const isCloudyPass = Boolean(activePass?.is_cloudy);
  const cloudPctValue = activePass?.cloud_pct ?? 0;

  return (
    <div className="map-wrapper">
      <MapContainer
        center={[30.885, 30.485]}
        zoom={15}
        maxZoom={19}
        zoomControl={false}
        className="leaflet-box"
      >
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
          maxNativeZoom={18}
          maxZoom={19}
        />
        {basemap === "hybrid" && (
          <TileLayer
            url="https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
            maxNativeZoom={18}
            maxZoom={19}
          />
        )}

        <FieldBoundaryController
          geometry={geometry}
          onGeometryChange={onGeometryChange}
          onLiveAreaChange={onLiveAreaChange}
          drawTool={drawTool}
          onDrawToolChange={setDrawTool}
          fitTrigger={fitTrigger}
          zoomTrigger={zoomTrigger}
          focusTarget={focusTarget}
          focusBounds={focusBounds}
          geometryToolsEnabled={geometryToolsEnabled}
          measureMode={measureMode}
          onMeasureClick={handleMeasureClick}
          onMeasureClear={handleMeasureClear}
          onScaleMetersChange={setScaleMeters}
          coordsTextRef={coordsTextRef}
          probeChipRef={probeChipRef}
          activePassRef={activePassRef}
          activeLayerRef={activeLayerRef}
          showCloudsRef={showCloudsRef}
        />

        {showFocusTarget && focusTarget && (
          <CircleMarker
            center={[focusTarget.lat, focusTarget.lng]}
            radius={7}
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: "#2f7ff0",
              fillOpacity: 1,
            }}
          />
        )}

        {indexOverlayUrl && overlayBounds && (
          <ImageOverlay
            key={`${activePass.date}-${activeLayer}-${opacity}`}
            url={indexOverlayUrl}
            bounds={overlayBounds}
            opacity={opacity}
            zIndex={25}
          />
        )}

        {showClouds && activePass?.cloud_zones_geojson?.features?.length > 0 && (
          <GeoJSON
            key={`${activePass.date}-clouds`}
            data={activePass.cloud_zones_geojson}
            style={cloudZoneStyle}
          />
        )}

        {(activeLayer === "stress" || showZoneOverlay) &&
          activePass?.stress_zones_geojson?.features?.length > 0 && (
            <GeoJSON
              key={`${activePass.date}-zones-${activeLayer}-${opacity}-${analysis?.active_model_mode}`}
              data={activePass.stress_zones_geojson}
              style={stressStyle}
              onEachFeature={onEachStressZone}
            />
          )}

        {isRalstoniaRun &&
          sensorPins.map((pin) => (
            <CircleMarker
              key={pin.sensor_id}
              center={[pin.lat, pin.lng]}
              radius={8}
              pathOptions={{
                color: "#ffffff",
                weight: 2.5,
                fillColor: pin.severity === "infected" ? "#ef4444" : "#06b6d4",
                fillOpacity: 0.95,
              }}
            >
              <Popup>
                <div style={{ fontSize: "12px", lineHeight: 1.45 }}>
                  <strong>Install LeafGuard IoT: {pin.sensor_id}</strong>
                  <br />
                  Zone Status: <b>{String(pin.severity).toUpperCase()}</b>
                  <br />
                  Ralstonia Risk: <b>{pin.infection_risk_pct}%</b> ({pin.area_m2} m²)
                  <br />
                  Primary Driver: {pin.primary_driver}
                  <br />
                  GPS: <code>{pin.lat}, {pin.lng}</code>
                </div>
              </Popup>
            </CircleMarker>
          ))}

        {measurePts.length > 0 && (
          <>
            <Polyline
              positions={measurePts}
              pathOptions={{ color: "#38bdf8", weight: 2.5, dashArray: "6 6" }}
            />
            {measurePts.map((pt, idx) => (
              <CircleMarker
                key={idx}
                center={pt}
                radius={4}
                pathOptions={{ color: "#ffffff", fillColor: "#38bdf8", fillOpacity: 1 }}
              />
            ))}
          </>
        )}
      </MapContainer>

      <div className="map-coords-badge">
        <span ref={coordsTextRef}>30.8850° N &bull; 30.4850° E</span>
        <span ref={probeChipRef} className="probe-chip" style={{ display: "none" }} />
      </div>

      <div className="map-topright-hud">
        <button
          type="button"
          className="basemap-chip"
          onClick={() => setBasemap((b) => (b === "satellite" ? "hybrid" : "satellite"))}
        >
          {basemap === "satellite" ? "Satellite" : "Hybrid Labels"}
        </button>
        <div className="map-scale-bar">
          {scaleMeters >= 1000 ? `${scaleMeters / 1000} km` : `${scaleMeters} m`}
        </div>
      </div>

      {showClouds && isCloudyPass && (
        <div className="map-cloud-alert">
          <Cloud size={16} />
          <span>
            Cloud ({cloudPctValue}%) on {formatLongDate(activePass.date)}
          </span>
        </div>
      )}

      {(drawTool || measureMode || !geometry) && (
        <div className="map-draw-hint">
          {!geometry &&
            !drawTool &&
            !measureMode &&
            "Draw a field on the map or enter coordinates like 31.0436° N 30.4870° E above."}
          {drawTool === "Polygon" &&
            "Click points around your field · Double-click or click first point to finish · Backspace to undo"}
          {drawTool === "Rectangle" &&
            "Click one corner, move to size the field box, then click to finish · Esc to cancel"}
          {drawTool === "Edit" &&
            "Drag white corner handles or midpoints to reshape · Click a corner to remove it"}
          {measureMode &&
            `Ruler: ${measuredDistanceM.toFixed(0)} m (click points to measure, right-click or Esc to exit)`}
        </div>
      )}

      <div className="map-tool-stack">
        {geometryToolsEnabled && (
          <div className="tool-stack-group">
            <button
              type="button"
              className={`stack-btn ${drawTool === "Polygon" ? "active" : ""}`}
              title="Draw custom field polygon"
              onClick={() => setDrawTool(drawTool === "Polygon" ? null : "Polygon")}
            >
              <Pentagon size={16} />
            </button>
            <button
              type="button"
              className={`stack-btn ${drawTool === "Rectangle" ? "active" : ""}`}
              title="Draw rectangular field box"
              onClick={() => setDrawTool(drawTool === "Rectangle" ? null : "Rectangle")}
            >
              <Square size={16} />
            </button>
            {geometry && (
              <>
              <button
                type="button"
                className={`stack-btn ${drawTool === "Edit" ? "active" : ""}`}
                title="Edit corners & edges"
                onClick={() => setDrawTool(drawTool === "Edit" ? null : "Edit")}
              >
                <Edit3 size={16} />
              </button>
              <button
                type="button"
                className="stack-btn danger"
                title="Clear field boundary"
                onClick={onClearField}
              >
                <Trash2 size={15} />
              </button>
              </>
            )}
          </div>
        )}

        <div className="tool-stack-group">
          <button
            type="button"
            className="stack-btn"
            title="Zoom in"
            onClick={() => setZoomTrigger((z) => (z > 0 ? z + 1 : 1))}
          >
            <Plus size={17} />
          </button>
          <button
            type="button"
            className="stack-btn"
            title="Zoom out"
            onClick={() => setZoomTrigger((z) => (z < 0 ? z - 1 : -1))}
          >
            <Minus size={17} />
          </button>
        </div>

        <div className="tool-stack-group">
          <button
            type="button"
            className={`stack-btn ${measureMode ? "active" : ""}`}
            title="Measure distance"
            onClick={() => {
              setMeasureMode((m) => !m);
              setMeasurePts([]);
            }}
          >
            <Ruler size={16} />
          </button>
          <button
            type="button"
            className="stack-btn"
            title="Center on field"
            disabled={!geometry}
            onClick={() => setFitTrigger((n) => n + 1)}
          >
            <LocateFixed size={16} />
          </button>
        </div>
      </div>

      {activePass && (
        <div className="map-bottomright-stack">
          {(activeLayer === "stress" || showZoneOverlay) &&
            activePass.stress_zones_geojson?.features?.length > 0 && (
              <div className="map-legend zone-legend">
                <div className="legend-title">Flagged zones</div>
                <span><i className="zone-key zone-key--watch" /> Watch · inspect</span>
                <span><i className="zone-key zone-key--high" /> {isRalstoniaRun ? "High risk" : "Stressed"} · prioritize</span>
              </div>
            )}
          {activeIndexMeta && indexOverlayUrl && dynamicRange && (
            <div className="map-legend">
              <div className="legend-title">
                {activeIndexMeta.key} — Index values
              </div>
              <div className="legend-swatches">
                {activeIndexMeta.swatches.map((hex, i) => {
                  const stepSize =
                    (dynamicRange[1] - dynamicRange[0]) /
                    activeIndexMeta.swatches.length;
                  const stepStart = (dynamicRange[0] + i * stepSize).toFixed(2);
                  const stepEnd = (
                    dynamicRange[0] +
                    (i + 1) * stepSize
                  ).toFixed(2);
                  return (
                    <span
                      key={hex + i}
                      className="legend-swatch"
                      style={{ backgroundColor: hex }}
                      title={`${stepStart} to ${stepEnd}`}
                    />
                  );
                })}
              </div>
              <div className="legend-labels">
                <span>{dynamicRange[0].toFixed(1)}</span>
                <span>{((dynamicRange[0] + dynamicRange[1]) / 2).toFixed(1)}</span>
                <span>{dynamicRange[1].toFixed(1)}</span>
              </div>
              <p className="legend-caption">Relative index values · yellow alone does not indicate stress.</p>
            </div>
          )}

          <div className="map-floating-bar">
            <span className="bar-tag">Sentinel 2</span>
            <div className="bar-opacity" title="Heatmap opacity">
              <SlidersHorizontal size={13} />
              <input
                type="range"
                min="0.2"
                max="1"
                step="0.05"
                value={opacity}
                onChange={(e) => setOpacity(parseFloat(e.target.value))}
              />
            </div>
            <button
              type="button"
              className="bar-dl-btn"
              title="Download PNG overlay"
              onClick={onDownloadLayer}
            >
              <Download size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
