import { useCallback, useState } from "react";
import { LocateFixed, Search } from "lucide-react";
import FieldAnalysisControls from "../../components/controls/FieldAnalysisControls";
import FieldBoundaryMap from "../../components/map/FieldBoundaryMap";
import { computeAreaHectares, parseCoordinateInput } from "../../utils/geoUtils";
import {
  confirmAction,
  showErrorAlert,
  showSuccessToast,
} from "../../utils/sweetAlert";

export default function FieldEditorPage({ fields, onCancel, onSave }) {
  const [geometry, setGeometry] = useState(null);
  const [liveAreaHa, setLiveAreaHa] = useState(0);
  const [coordsText, setCoordsText] = useState("");
  const [coordinatesDirty, setCoordinatesDirty] = useState(false);
  const [fieldName, setFieldName] = useState("");
  const [plantingDate, setPlantingDate] = useState("");
  const [drawTool, setDrawTool] = useState(null);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [zoomTrigger, setZoomTrigger] = useState(0);
  const [focusBounds, setFocusBounds] = useState(null);
  const [focusTarget, setFocusTarget] = useState(null);
  const [opacity, setOpacity] = useState(0.88);
  const [searchText, setSearchText] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const syncGeometry = useCallback((nextGeometry) => {
    setGeometry(nextGeometry);
    setLiveAreaHa(computeAreaHectares(nextGeometry));
    setCoordinatesDirty(false);

    const ring = nextGeometry?.coordinates?.[0]?.slice(0, -1);
    if (!ring?.length) {
      setCoordsText("");
      return;
    }

    const averageLat = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
    const averageLon = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
    setCoordsText(
      `${Math.abs(averageLat).toFixed(4)}° ${averageLat >= 0 ? "N" : "S"} ${Math.abs(averageLon).toFixed(4)}° ${averageLon >= 0 ? "E" : "W"}`
    );
    setError("");
  }, []);

  const cancelDraft = async () => {
    const hasDraft = Boolean(geometry || coordsText.trim() || fieldName.trim() || plantingDate);
    if (hasDraft) {
      const confirmation = await confirmAction({
        title: "Discard this new field?",
        text: "Your unsaved boundary and field details will be lost.",
        confirmButtonText: "Discard field",
        cancelButtonText: "Continue editing",
      });
      if (!confirmation.isConfirmed) return;
    }
    onCancel();
  };

  const handleCoordinatesChange = useCallback((value) => {
    setCoordsText(value);
    setCoordinatesDirty(true);
    if (!value.trim()) {
      setGeometry(null);
      setLiveAreaHa(0);
      setError("");
      return;
    }

    const parsedGeometry = parseCoordinateInput(value);
    if (parsedGeometry) {
      setGeometry(parsedGeometry);
      setLiveAreaHa(computeAreaHectares(parsedGeometry));
      setCoordinatesDirty(false);
      setFitTrigger((value) => value + 1);
      setDrawTool(null);
      setError("");
    }
  }, []);

  const applyCoordinates = useCallback(async () => {
    const parsedGeometry = parseCoordinateInput(coordsText);
    if (!parsedGeometry) {
      const message = "Enter coordinates like 31.0436° N 30.4870° E or min_lon, min_lat, max_lon, max_lat.";
      setError(message);
      await showErrorAlert("Invalid coordinates", message);
      return;
    }

    setGeometry(parsedGeometry);
    setLiveAreaHa(computeAreaHectares(parsedGeometry));
    setCoordinatesDirty(false);
    setFitTrigger((value) => value + 1);
    setDrawTool(null);
    setError("");
  }, [coordsText]);

  const clearGeometry = useCallback(async () => {
    if (geometry) {
      const confirmation = await confirmAction({
        title: "Clear this boundary?",
        text: "The current field boundary will be removed.",
        confirmButtonText: "Clear boundary",
        cancelButtonText: "Keep boundary",
      });
      if (!confirmation.isConfirmed) return;
    }

    setGeometry(null);
    setLiveAreaHa(0);
    setCoordsText("");
    setCoordinatesDirty(false);
    setDrawTool(null);
    setError("");
  }, [geometry]);

  const saveField = async () => {
    const geometryToSave = coordinatesDirty ? parseCoordinateInput(coordsText) : geometry;
    let validationError = "";
    if (coordinatesDirty && !geometryToSave) {
      validationError = "Enter valid coordinates or clear the coordinate field before continuing.";
    } else if (!geometryToSave) {
      validationError = "Draw a boundary or enter valid coordinates before continuing.";
    } else if (!plantingDate) {
      validationError = "Select the planting date for this field.";
    }
    const areaToSave = geometryToSave ? computeAreaHectares(geometryToSave) : 0;
    if (!validationError && (areaToSave < 0.05 || areaToSave > 1000)) {
      validationError = "Field area must be between 0.05 and 1,000 hectares.";
    }
    if (validationError) {
      setError(validationError);
      await showErrorAlert("Unable to create field", validationError);
      return;
    }

    if (saving) return;
    setSaving(true);
    const saved = await onSave({
      name: fieldName.trim() || `Field ${fields.length + 1}`,
      crop: "Potato",
      geometry: geometryToSave,
      area: Number(areaToSave.toFixed(2)),
      plantingDate,
    });
    setSaving(false);
    if (!saved) {
      const message = "The field could not be saved. Check the database connection and try again.";
      setError(message);
      await showErrorAlert("Field not saved", message);
      return;
    }
    await showSuccessToast("Field created");
  };

  const searchPlace = async (event) => {
    event.preventDefault();
    const query = searchText.trim();
    if (!query) return;

    setSearching(true);
    setError("");
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.search = new URLSearchParams({
        format: "json",
        limit: "1",
        countrycodes: "eg",
        q: query,
      }).toString();
      const response = await fetch(url);
      if (!response.ok) throw new Error("Place search is unavailable right now.");

      const results = await response.json();
      if (!Array.isArray(results) || !results.length) {
        setError("No place found in Egypt. Try another name.");
        return;
      }

      const bounds = results[0].boundingbox.map(Number);
      if (bounds.length !== 4 || !bounds.every(Number.isFinite)) {
        throw new Error("The place search returned invalid map coordinates.");
      }
      const [south, north, west, east] = bounds;
      setFocusBounds([[south, west], [north, east]]);
    } catch (searchError) {
      setError(searchError.message || "Place search is unavailable right now.");
    } finally {
      setSearching(false);
    }
  };

  const locateUser = () => {
    if (!navigator.geolocation) {
      setError("Location is not available in this browser.");
      return;
    }

    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (
          coords.latitude < 21.5 || coords.latitude > 32.2 ||
          coords.longitude < 24.5 || coords.longitude > 37
        ) {
          setError("Your location is outside Egypt.");
          return;
        }
        setFocusTarget({ lat: coords.latitude, lng: coords.longitude, ts: Date.now() });
      },
      () => {
        setLocating(false);
        setError("Could not get your location. Check the browser permission.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  return (
    <section className="field-editor-page view-enter">
      <header className="page-head">
        <div>
          <h1 className="page-head__title">Add a field</h1>
          <p className="page-head__text">
            Draw a boundary on the map or enter coordinates. You can edit it before saving.
          </p>
        </div>
        <button type="button" className="btn btn--light" onClick={cancelDraft}>Back to fields</button>
      </header>

      <FieldAnalysisControls
        mode="create"
        geometry={geometry}
        drawTool={drawTool}
        setDrawTool={setDrawTool}
        onClearField={clearGeometry}
        coordsText={coordsText}
        onCoordsChange={handleCoordinatesChange}
        onApplyCoords={applyCoordinates}
        fieldName={fieldName}
        setFieldName={setFieldName}
        plantingDate={plantingDate}
        setPlantingDate={setPlantingDate}
        loading={saving}
        onSaveField={saveField}
        onCancel={cancelDraft}
        error={error}
      />

      <section className="field-editor-map-card">
        <div className="field-editor-map-head">
          <div>
            <h2>Field boundary</h2>
            <p>{geometry ? `Current area: ${liveAreaHa.toFixed(2)} ha` : "Use the map controls to draw your field."}</p>
          </div>
          <form className="map-place-search" onSubmit={searchPlace}>
            <input
              className="text-input"
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Search a place in Egypt"
              aria-label="Search a place in Egypt"
            />
            <button type="submit" className="mode-btn" disabled={searching}>
              <Search size={15} /> {searching ? "Searching..." : "Search"}
            </button>
            <button type="button" className="mode-btn" disabled={locating} onClick={locateUser}>
              <LocateFixed size={15} /> {locating ? "Locating..." : "My location"}
            </button>
          </form>
        </div>

        <FieldBoundaryMap
          geometry={geometry}
          onGeometryChange={syncGeometry}
          onLiveAreaChange={setLiveAreaHa}
          onClearField={clearGeometry}
          drawTool={drawTool}
          setDrawTool={setDrawTool}
          fitTrigger={fitTrigger}
          setFitTrigger={setFitTrigger}
          zoomTrigger={zoomTrigger}
          setZoomTrigger={setZoomTrigger}
          focusTarget={focusTarget}
          focusBounds={focusBounds}
          showFocusTarget={Boolean(focusTarget)}
          geometryToolsEnabled
          activePass={null}
          activeLayer="NDVI"
          opacity={opacity}
          setOpacity={setOpacity}
          showClouds={false}
          showZoneOverlay={false}
          isRalstoniaRun={false}
          sensorPins={[]}
          analysis={null}
          onDownloadLayer={null}
        />
      </section>
    </section>
  );
}
