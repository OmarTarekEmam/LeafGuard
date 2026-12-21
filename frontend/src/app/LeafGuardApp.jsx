import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import "../styles/app.css";
import "../styles/dashboard.css";

import { analyzeField, fetchModelStatus } from "../services/fieldApi";
import { computeAreaHectares, parseCoordinateInput } from "../utils/geoUtils";
import {
  confirmAction,
  showErrorAlert,
  showSuccessToast,
} from "../utils/sweetAlert";
import { DEMO_CREDENTIALS } from "../constants/auth";

import NavigationSidebar from "../components/layout/NavigationSidebar";
import LoginPage from "../pages/login/LoginPage";
import FieldsPage from "../pages/fields/FieldsPage";
import FieldEditorPage from "../pages/field-editor/FieldEditorPage";
import SatellitePage from "../pages/satellite/SatellitePage";

function loadSavedFields() {
  try {
    const saved = window.localStorage.getItem("leafguard.fields");
    const parsed = saved ? JSON.parse(saved) : [];
    if (!Array.isArray(parsed)) {
      throw new Error("Saved field data is invalid.");
    }

    const fields = parsed.map((field, index) => {
      if (!field || typeof field !== "object") {
        throw new Error(`Saved field ${index + 1} is invalid.`);
      }

      let fieldGeometry = field.geometry;
      if (!fieldGeometry && Array.isArray(field.coords) && field.coords.length >= 3) {
        const ring = field.coords.map(([lat, lon]) => [lon, lat]);
        const [firstLon, firstLat] = ring[0];
        const [lastLon, lastLat] = ring[ring.length - 1];
        if (firstLon !== lastLon || firstLat !== lastLat) ring.push([firstLon, firstLat]);
        fieldGeometry = { type: "Polygon", coordinates: [ring] };
      }
      if (fieldGeometry?.type !== "Polygon" || fieldGeometry.coordinates?.[0]?.length < 4) {
        throw new Error(`Saved field ${index + 1} has an invalid boundary.`);
      }

      return {
        ...field,
        name: field.name || `Field ${index + 1}`,
        crop: field.crop || "Potato",
        geometry: fieldGeometry,
        area: Number.isFinite(Number(field.area))
          ? Number(field.area)
          : computeAreaHectares(fieldGeometry),
        plantingDate: field.plantingDate || "2026-09-25",
      };
    });
    return { fields, error: "" };
  } catch (error) {
    return {
      fields: [],
      error: error.message || "Saved fields could not be loaded from this browser.",
    };
  }
}

export default function LeafGuardApp() {
  const timelineRef = useRef(null);

  const [initialFields] = useState(loadSavedFields);
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => window.localStorage.getItem("leafguard.session") === DEMO_CREDENTIALS.email
  );
  const [authError, setAuthError] = useState("");
  const [activeView, setActiveView] = useState("fields");
  const [savedFields, setSavedFields] = useState(initialFields.fields);
  const [storageError, setStorageError] = useState(initialFields.error);
  const [activeFieldId, setActiveFieldId] = useState(null);
  const [fieldName, setFieldName] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [geometry, setGeometry] = useState(null);
  const [liveAreaHa, setLiveAreaHa] = useState(0);
  const [coordsText, setCoordsText] = useState("");
  const [coordinatesDirty, setCoordinatesDirty] = useState(false);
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
  const editSnapshotRef = useRef(null);

  const persistFields = (nextFields) => {
    try {
      window.localStorage.setItem("leafguard.fields", JSON.stringify(nextFields));
      setSavedFields(nextFields);
      setStorageError("");
      return true;
    } catch (writeError) {
      setStorageError(writeError.message || "Saved fields could not be written to this browser.");
      return false;
    }
  };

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
    if (isAuthenticated) refreshModelAvailability();
  }, [isAuthenticated, refreshModelAvailability]);

  const handleLogin = async (email, password) => {
    if (
      email.trim().toLowerCase() !== DEMO_CREDENTIALS.email ||
      password !== DEMO_CREDENTIALS.password
    ) {
      return "The username or password is incorrect.";
    }

    const confirmation = await confirmAction({
      title: "Sign in?",
      text: "Continue to your LeafGuard fields?",
      confirmButtonText: "Sign in",
      cancelButtonText: "Cancel",
    });
    if (!confirmation.isConfirmed) return "";

    try {
      window.localStorage.setItem("leafguard.session", DEMO_CREDENTIALS.email);
    } catch (writeError) {
      return writeError.message || "Your login could not be saved in this browser.";
    }

    setAuthError("");
    setActiveView("fields");
    setIsAuthenticated(true);
    return "";
  };

  const hasUnsavedEditChanges = () => {
    const snapshot = editSnapshotRef.current;
    return Boolean(
      snapshot &&
      (
        snapshot.geometry !== geometry ||
        snapshot.liveAreaHa !== liveAreaHa ||
        snapshot.coordsText !== coordsText ||
        snapshot.coordinatesDirty !== coordinatesDirty ||
        snapshot.fieldName !== fieldName ||
        snapshot.plantingDate !== plantingDate
      )
    );
  };

  const handleLogout = async () => {
    const confirmation = await confirmAction({
      title: "Log out?",
      text: hasUnsavedEditChanges()
        ? "You have unsaved field changes. Logging out will discard them."
        : "You can sign in again using your demo account.",
      confirmButtonText: "Log out",
      cancelButtonText: "Stay signed in",
    });
    if (!confirmation.isConfirmed) return;

    try {
      window.localStorage.removeItem("leafguard.session");
    } catch (removeError) {
      const message = removeError.message || "You could not be logged out of this browser.";
      setAuthError(message);
      await showErrorAlert("Logout failed", message);
      return;
    }

    editSnapshotRef.current = null;
    setIsEditing(false);
    setActiveView("satellite");
    setActiveFieldId(null);
    setFieldName("");
    setGeometry(null);
    setLiveAreaHa(0);
    setCoordsText("");
    setCoordinatesDirty(false);
    setDrawTool(null);
    setFocusTarget(null);
    invalidateAnalysis();
    setAuthError("");
    setIsAuthenticated(false);
  };

  const activePass = useMemo(() => {
    if (!analysis?.passes?.length) return null;
    if (selectedPassDate) {
      const found = analysis.passes.find((p) => p.date === selectedPassDate);
      if (found) return found;
    }
    return analysis.passes[analysis.passes.length - 1];
  }, [analysis, selectedPassDate]);

  const syncGeometry = useCallback((newGeom) => {
    invalidateAnalysis();
    setGeometry(newGeom);
    setCoordinatesDirty(false);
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

  const handleOpenSavedField = (field) => {
    editSnapshotRef.current = null;
    setActiveFieldId(field.id);
    setFieldName(field.name);
    setIsEditing(false);
    setDrawTool(null);
    setActiveView("satellite");
    setPlantingDate(field.plantingDate);
    setFocusTarget(null);
    syncGeometry(field.geometry);
    setFitTrigger((n) => n + 1);
  };

  const handleCreateField = (field) => {
    if (!persistFields([...savedFields, field])) return false;
    handleOpenSavedField(field);
    return true;
  };

  const handleDeleteField = (id) => {
    if (!persistFields(savedFields.filter((field) => field.id !== id))) return false;
    if (activeFieldId === id) {
      editSnapshotRef.current = null;
      setActiveFieldId(null);
      setFieldName("");
      setIsEditing(false);
      setGeometry(null);
      setLiveAreaHa(0);
      setCoordsText("");
      setCoordinatesDirty(false);
      invalidateAnalysis();
    }
    return true;
  };

  const handleStartEditing = () => {
    if (!activeFieldId || !geometry || loading) return;
    editSnapshotRef.current = {
      geometry,
      liveAreaHa,
      coordsText,
      coordinatesDirty,
      fieldName,
      plantingDate,
      analysis,
      selectedPassDate,
      activeLayer,
      showZoneOverlay,
    };
    setIsEditing(true);
    setDrawTool("Edit");
    setError("");
  };

  const handleCancelEditing = async () => {
    const snapshot = editSnapshotRef.current;
    if (hasUnsavedEditChanges()) {
      const confirmation = await confirmAction({
        title: "Discard field changes?",
        text: "Your unsaved edits will be lost.",
        confirmButtonText: "Discard changes",
        cancelButtonText: "Keep editing",
      });
      if (!confirmation.isConfirmed) return false;
    }

    if (snapshot) {
      analysisRequestVersionRef.current += 1;
      setGeometry(snapshot.geometry);
      setLiveAreaHa(snapshot.liveAreaHa);
      setCoordsText(snapshot.coordsText);
      setCoordinatesDirty(snapshot.coordinatesDirty);
      setFieldName(snapshot.fieldName);
      setPlantingDate(snapshot.plantingDate);
      setAnalysis(snapshot.analysis);
      setSelectedPassDate(snapshot.selectedPassDate);
      setActiveLayer(snapshot.activeLayer);
      setShowZoneOverlay(snapshot.showZoneOverlay);
      setLoading(false);
      setError("");
    }
    editSnapshotRef.current = null;
    setDrawTool(null);
    setIsEditing(false);
    return true;
  };

  const handleSaveEditing = async () => {
    const snapshot = editSnapshotRef.current;
    let validationError = "";
    if (coordinatesDirty && !parseCoordinateInput(coordsText)) {
      validationError = "Enter valid coordinates or clear the coordinate field before saving.";
    } else if (!activeFieldId || !geometry) {
      validationError = "A field boundary is required before saving.";
    } else if (liveAreaHa < 0.05 || liveAreaHa > 1000) {
      validationError = "Field area must be between 0.05 and 1,000 hectares.";
    } else if (!plantingDate) {
      validationError = "Select the planting date for this field.";
    }
    if (validationError) {
      setError(validationError);
      await showErrorAlert("Unable to save changes", validationError);
      return;
    }

    setError("");
    const confirmation = await confirmAction({
      title: "Save field changes?",
      text: "The updated boundary and planting date will be saved.",
      confirmButtonText: "Save changes",
      cancelButtonText: "Keep editing",
    });
    if (!confirmation.isConfirmed) return;

    const nextFields = savedFields.map((field) => (
      field.id === activeFieldId
        ? {
            ...field,
            name: fieldName.trim() || field.name,
            geometry,
            area: Number(liveAreaHa.toFixed(2)),
            plantingDate,
          }
        : field
    ));
    if (!persistFields(nextFields)) {
      const message = "The changes could not be saved. Check browser storage and try again.";
      setError(message);
      await showErrorAlert("Changes not saved", message);
      return;
    }

    editSnapshotRef.current = null;
    setIsEditing(false);
    setDrawTool(null);
    if (
      !snapshot ||
      snapshot.geometry !== geometry ||
      snapshot.plantingDate !== plantingDate
    ) {
      invalidateAnalysis();
    }
    await showSuccessToast("Field changes saved");
  };

  const handleNavigate = async (view) => {
    if (isEditing && !(await handleCancelEditing())) return;
    setActiveView(view);
  };

  const handleClearField = async () => {
    if (geometry) {
      const confirmation = await confirmAction({
        title: "Clear this boundary?",
        text: "The current field boundary will be removed from this edit.",
        confirmButtonText: "Clear boundary",
        cancelButtonText: "Keep boundary",
      });
      if (!confirmation.isConfirmed) return;
    }

    setDrawTool(null);
    invalidateAnalysis();
    setGeometry(null);
    setLiveAreaHa(0);
    setCoordsText("");
    setCoordinatesDirty(false);
  };

  const handleCoordsChange = (val) => {
    setCoordsText(val);
    setCoordinatesDirty(true);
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

  const handleApplyCoords = async () => {
    const poly = parseCoordinateInput(coordsText);
    if (!poly) {
      const message = "Enter coordinates like 31.0436° N 30.4870° E or min_lon, min_lat, max_lon, max_lat";
      setError(message);
      await showErrorAlert("Invalid coordinates", message);
      return;
    }
    invalidateAnalysis();
    setGeometry(poly);
    setLiveAreaHa(computeAreaHectares(poly));
    setCoordinatesDirty(false);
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
        const message = err.message || "Could not connect to LeafGuard backend.";
        setError(message);
        await showErrorAlert("Analysis failed", message);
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

  if (!isAuthenticated) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <div
      className={`app ${
        activeView === "satellite" || activeView === "create"
          ? "app--full-height-sidebar"
          : ""
      }`}
    >
      <NavigationSidebar
        activeView={activeView === "create" ? "fields" : activeView}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
        logoutError={authError}
      />

      <main className="main">
        {activeView === "fields" ? (
          <FieldsPage
            fields={savedFields}
            storageError={storageError}
            onAddField={() => setActiveView("create")}
            onDeleteField={handleDeleteField}
            onOpenField={handleOpenSavedField}
          />
        ) : activeView === "create" ? (
          <FieldEditorPage
            fields={savedFields}
            onCancel={() => setActiveView("fields")}
            onSave={handleCreateField}
          />
        ) : (
          <SatellitePage
            field={{
              id: activeFieldId,
              name: fieldName,
              areaHa: liveAreaHa,
              geometry,
              coordsText,
              plantingDate,
            }}
            ui={{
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
            }}
            analysisState={{ data: analysis, activePass }}
            actions={{
              onAnalyze: handleAnalyze,
              onApplyCoords: handleApplyCoords,
              onCancel: handleCancelEditing,
              onClearField: handleClearField,
              onCoordsChange: handleCoordsChange,
              onDownloadLayer: handleDownloadLayer,
              onGeometryChange: syncGeometry,
              onLiveAreaChange: setLiveAreaHa,
              onRefreshModel: refreshModelAvailability,
              onSaveField: handleSaveEditing,
              onStartEditing: handleStartEditing,
              onToggleLayer: toggleIndexLayer,
              setActiveLayer,
              setDrawTool,
              setFieldName,
              setFitTrigger,
              setFocusTarget,
              setOpacity,
              setPlantingDate,
              setSelectedModel,
              setSelectedPassDate,
              setShowClouds,
              setShowZoneOverlay,
              setZoomTrigger,
            }}
            timelineRef={timelineRef}
            onBrowseFields={() => setActiveView("fields")}
            onCreateField={() => setActiveView("create")}
          />
        )}
      </main>
    </div>
  );
}