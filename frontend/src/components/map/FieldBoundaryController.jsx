import { useEffect, useLayoutEffect, useRef } from "react";
import { useMap, useMapEvents } from "react-leaflet";
import * as L from "leaflet";
import { classifyPixelCover } from "../../utils/spectralUtils";
import { computeAreaHectares, isPointInPolygon } from "../../utils/geoUtils";

export default function FieldBoundaryController({
  geometry,
  onGeometryChange,
  onLiveAreaChange,
  drawTool,
  onDrawToolChange,
  fitTrigger,
  zoomTrigger,
  focusTarget,
  focusBounds,
  geometryToolsEnabled,
  measureMode,
  onMeasureClick,
  onMeasureClear,
  onScaleMetersChange,
  coordsTextRef,
  probeChipRef,
  activePassRef,
  activeLayerRef,
  showCloudsRef,
}) {
  const map = useMap();
  const polyLayerRef = useRef(null);
  const hoverTooltipRef = useRef(null);
  const draggingRef = useRef(false);
  const skipNextRebuildRef = useRef(false);

  const stateRef = useRef({
    drawTool,
    measureMode,
    onDrawToolChange,
    onMeasureClick,
    onMeasureClear,
  });
  useLayoutEffect(() => {
    stateRef.current = {
      drawTool, measureMode, onDrawToolChange, onMeasureClick, onMeasureClear,
    };
  }, [drawTool, measureMode, onDrawToolChange, onMeasureClick, onMeasureClear]);

  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      map.invalidateSize({ pan: false, debounceMoveend: true });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    map.dragging.enable();
    map.scrollWheelZoom.enable();

    const tt = L.tooltip({
      permanent: true,
      direction: "right",
      offset: [14, 0],
      className: "leafguard-pixel-tooltip",
      interactive: false,
    });
    const container = map.getContainer();
    const showCursor = () => container.classList.add("has-pixel-tooltip");
    const hideCursor = () => container.classList.remove("has-pixel-tooltip");
    tt.on("add", showCursor);
    tt.on("remove", hideCursor);
    const onDragStart = () => {
      draggingRef.current = true;
      if (map.hasLayer(tt)) map.removeLayer(tt);
      if (probeChipRef.current) probeChipRef.current.style.display = "none";
    };
    const onDragEnd = () => {
      draggingRef.current = false;
    };
    map.on("dragstart", onDragStart);
    map.on("dragend", onDragEnd);
    hoverTooltipRef.current = tt;

    return () => {
      map.off("dragstart", onDragStart);
      map.off("dragend", onDragEnd);
      draggingRef.current = false;
      tt.remove();
      hideCursor();
      hoverTooltipRef.current = null;
    };
  }, [map, probeChipRef]);

  useEffect(() => {
    const tt = hoverTooltipRef.current;
    if (tt && map.hasLayer(tt)) map.removeLayer(tt);
    if (probeChipRef.current) probeChipRef.current.style.display = "none";
  }, [drawTool, measureMode, geometry, map, probeChipRef]);

  useEffect(() => {
    if (skipNextRebuildRef.current) {
      skipNextRebuildRef.current = false;
      return;
    }

    if (polyLayerRef.current) {
      polyLayerRef.current.remove();
      polyLayerRef.current = null;
    }

    if (geometry?.coordinates?.[0]) {
      const latlngs = geometry.coordinates[0]
        .slice(0, -1)
        .map(([lon, lat]) => [lat, lon]);

      const polygon = L.polygon(latlngs, {
        className: "leafguard-field-boundary",
        color: "#ffffff",
        weight: 3.5,
        fillColor: "#ffffff",
        fillOpacity: 0.02,
        interactive: geometryToolsEnabled,
      }).addTo(map);

      const syncFromLeaflet = () => {
        const updated = polygon.toGeoJSON().geometry;
        skipNextRebuildRef.current = true;
        onGeometryChange(updated);
        onLiveAreaChange(computeAreaHectares(updated));
      };

      polygon.on("pm:markerdrag", () => {
        onLiveAreaChange(computeAreaHectares(polygon.toGeoJSON().geometry));
      });
      polygon.on("pm:markerdragend", syncFromLeaflet);
      polygon.on("pm:vertexadded", syncFromLeaflet);
      polygon.on("pm:vertexremoved", syncFromLeaflet);
      polygon.on("pm:dragend", syncFromLeaflet);

      polyLayerRef.current = polygon;
    }
  }, [geometry, geometryToolsEnabled, map, onGeometryChange, onLiveAreaChange]);

  useEffect(() => {
    if (fitTrigger > 0 && polyLayerRef.current) {
      const b = polyLayerRef.current.getBounds();
      if (b.isValid()) {
        map.fitBounds(b, { padding: [75, 75], maxZoom: 19 });
      }
    }
  }, [fitTrigger, map]);

  useEffect(() => {
    if (focusTarget && typeof focusTarget.lat === "number" && typeof focusTarget.lng === "number") {
      map.flyTo([focusTarget.lat, focusTarget.lng], 19, { duration: 0.8 });
    }
  }, [focusTarget, map]);

  useEffect(() => {
    if (focusBounds?.length === 2) {
      map.fitBounds(focusBounds, { padding: [40, 40], maxZoom: 17 });
    }
  }, [focusBounds, map]);

  useEffect(() => {
    if (!zoomTrigger) return;
    if (zoomTrigger > 0) map.zoomIn();
    else map.zoomOut();
  }, [zoomTrigger, map]);

  useEffect(() => {
    const updateScale = () => {
      const center = map.getCenter();
      const pt1 = map.latLngToContainerPoint(center);
      const pt2 = L.point(pt1.x + 72, pt1.y);
      const dist = map.distance(center, map.containerPointToLatLng(pt2));
      const steps = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
      const closest = steps.reduce((prev, curr) =>
        Math.abs(curr - dist) < Math.abs(prev - dist) ? curr : prev
      );
      onScaleMetersChange(closest);
    };
    updateScale();
    map.on("zoomend moveend", updateScale);
    return () => map.off("zoomend moveend", updateScale);
  }, [map, onScaleMetersChange]);

  useMapEvents({
    mousemove(e) {
      if (draggingRef.current) return;
      const { lat, lng } = e.latlng;
      if (coordsTextRef.current) {
        coordsTextRef.current.textContent = `${Math.abs(lat).toFixed(4)}° ${
          lat >= 0 ? "N" : "S"
        } • ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? "E" : "W"}`;
      }

      const pass = activePassRef.current;
      const layer = activeLayerRef.current;
      const cloudsEnabled = showCloudsRef.current;
      const bounds = pass?.index_overlays?.bounds;
      const grids = pass?.index_overlays?.probe_grids;
      const tt = hoverTooltipRef.current;

      if (!drawTool && !measureMode && isPointInPolygon(lat, lng, geometry) && pass && bounds && grids) {
        const [[south, west], [north, east]] = bounds;
        if (lat >= south && lat <= north && lng >= west && lng <= east) {
          const primaryKey = layer === "stress" ? "NDVI" : layer;
          const refGrid = grids[primaryKey] || grids.NDVI;
          if (refGrid && refGrid.length && refGrid[0]?.length) {
            const rows = refGrid.length;
            const cols = refGrid[0].length;
            const u = Math.min(0.9999, Math.max(0, (lng - west) / (east - west)));
            const v = Math.min(0.9999, Math.max(0, (north - lat) / (north - south)));
            const r0 = Math.floor(v * rows);
            const c0 = Math.floor(u * cols);

            const sampleGrid = (g) => {
              if (!g) return null;
              const raw = g[r0]?.[c0];
              if (raw !== null && raw !== undefined) {
                return typeof raw === "object" ? raw.value : raw;
              }
              for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                  const val = g[r0 + dr]?.[c0 + dc];
                  if (val !== null && val !== undefined) {
                    return typeof val === "object" ? val.value : val;
                  }
                }
              }
              return null;
            };

            const primaryVal = sampleGrid(grids[primaryKey]);
            const ndviVal = sampleGrid(grids.NDVI);

            if (primaryVal === "CLOUD" || (cloudsEnabled && pass.is_cloudy)) {
              const cPct = pass.cloud_pct ?? 100;
              if (probeChipRef.current) {
                probeChipRef.current.style.display = "inline-flex";
                probeChipRef.current.innerHTML = `☁ <strong>Cloudiness (${cPct}%)</strong>`;
              }
              if (tt) {
                tt.setLatLng(e.latlng).setContent(
                  `<div class="fp-main fp-cloud">☁ Cloudiness (${cPct}%)</div>` +
                    `<div class="fp-sub">Surface obscured by cloud/shadow</div>`
                );
                if (!map.hasLayer(tt)) tt.addTo(map);
              }
              return;
            }

            if (typeof primaryVal === "number") {
              const cover = classifyPixelCover(primaryKey, primaryVal, ndviVal);

              if (probeChipRef.current) {
                probeChipRef.current.style.display = "inline-flex";
                probeChipRef.current.innerHTML = `${cover.label} · ${primaryKey}: <strong>${primaryVal.toFixed(2)}</strong>`;
              }
              if (tt) {
                const others = ["NDVI", "NDRE", "NDMI", "NDWI"]
                  .filter((k) => k !== primaryKey && typeof sampleGrid(grids[k]) === "number")
                  .map((k) => `${k}: ${sampleGrid(grids[k]).toFixed(2)}`)
                  .join(" · ");

                tt.setLatLng(e.latlng).setContent(
                  `<div class="fp-class fp-class-${cover.key}">${cover.label}</div>` +
                    `<div class="fp-main">${primaryKey}: <strong>${primaryVal.toFixed(2)}</strong></div>` +
                    (others ? `<div class="fp-sub">${others}</div>` : "")
                );
                if (!map.hasLayer(tt)) tt.addTo(map);
              }
              return;
            }
          }
        }
      }

      if (probeChipRef.current) probeChipRef.current.style.display = "none";
      if (tt && map.hasLayer(tt)) map.removeLayer(tt);
    },
    mouseout() {
      if (probeChipRef.current) probeChipRef.current.style.display = "none";
      if (hoverTooltipRef.current && map.hasLayer(hoverTooltipRef.current)) {
        map.removeLayer(hoverTooltipRef.current);
      }
    },
    click(e) {
      if (stateRef.current.measureMode) {
        stateRef.current.onMeasureClick([e.latlng.lat, e.latlng.lng]);
      }
    },
    contextmenu() {
      if (stateRef.current.drawTool) stateRef.current.onDrawToolChange(null);
      if (stateRef.current.measureMode) stateRef.current.onMeasureClear();
    },
  });

  useEffect(() => {
    const handleCreate = (e) => {
      const geom = e.layer.toGeoJSON().geometry;
      e.layer.remove();
      onGeometryChange(geom);
      onLiveAreaChange(computeAreaHectares(geom));
      stateRef.current.onDrawToolChange(null);
    };
    map.on("pm:create", handleCreate);
    return () => map.off("pm:create", handleCreate);
  }, [map, onGeometryChange, onLiveAreaChange]);

  useEffect(() => {
    map.pm.disableDraw();
    if (polyLayerRef.current?.pm) {
      polyLayerRef.current.pm.disable();
    }

    if (!geometryToolsEnabled) {
      return;
    }

    if (drawTool) {
      map.doubleClickZoom.disable();
    } else {
      map.doubleClickZoom.enable();
    }

    if (drawTool === "Polygon") {
      map.pm.enableDraw("Polygon", {
        snappable: true,
        snapDistance: 12,
        allowSelfIntersection: false,
        templineStyle: { color: "#ffffff", weight: 2.5 },
        hintlineStyle: { color: "#38bdf8", weight: 2, dashArray: "5,5" },
        pathOptions: {
          color: "#ffffff",
          weight: 2.5,
          fillColor: "#38bdf8",
          fillOpacity: 0.12,
        },
      });
    } else if (drawTool === "Rectangle") {
      map.pm.enableDraw("Rectangle", {
        snappable: true,
        templineStyle: { color: "#ffffff", weight: 2.5 },
        pathOptions: {
          color: "#ffffff",
          weight: 2.5,
          fillColor: "#38bdf8",
          fillOpacity: 0.12,
        },
      });
    } else if (drawTool === "Edit" && polyLayerRef.current?.pm) {
      polyLayerRef.current.pm.enable({
        allowSelfIntersection: false,
        snappable: true,
      });
    }
  }, [drawTool, geometry, geometryToolsEnabled, map]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
      if (e.key === "Escape") {
        stateRef.current.onDrawToolChange(null);
        if (stateRef.current.measureMode) stateRef.current.onMeasureClear();
      } else if (
        (e.key === "Backspace" || e.key === "z") &&
        stateRef.current.drawTool === "Polygon"
      ) {
        if (map.pm.Draw?.Polygon?._removeLastVertex) {
          map.pm.Draw.Polygon._removeLastVertex();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [map]);

  return null;
}
