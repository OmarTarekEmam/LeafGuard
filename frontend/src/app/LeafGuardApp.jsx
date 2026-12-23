import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import "../styles/app.css";
import "../styles/dashboard.css";
import "../styles/inspectors.css";
import "../styles/sidebar.css";

import { analyzeField, fetchSavedAnalysis, fetchModelStatus, fetchFields, createField, updateField, archiveField } from "../services/fieldApi";
import { computeAreaHectares, parseCoordinateInput } from "../utils/geoUtils";
import {
  confirmAction,
  showErrorAlert,
  showSuccessToast,
} from "../utils/sweetAlert";
import { clearToken, getMe, getToken, login, logout, saveToken } from "../services/api";

import NavigationSidebar from "../components/layout/NavigationSidebar";
import LoginPage from "../pages/login/LoginPage";
import FieldsPage from "../pages/fields/FieldsPage";
import FieldEditorPage from "../pages/field-editor/FieldEditorPage";
import SatellitePage from "../pages/satellite/SatellitePage";
import InspectorsPage from "../pages/inspectors/InspectorsPage";

export default function LeafGuardApp() {
  const timelineRef = useRef(null);

  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(() => Boolean(getToken()));
  const isAuthenticated = Boolean(user);
  const [authError, setAuthError] = useState("");
  const [activeView, setActiveView] = useState("fields");
  const [savedFields, setSavedFields] = useState([]);
  const [storageError, setStorageError] = useState("");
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

  useEffect(() => {
    let cancelled = false;
    if (getToken()) {
      getMe().then((account) => { if (!cancelled) setUser(account); })
        .catch(() => { if (!cancelled) clearToken(); })
        .finally(() => { if (!cancelled) setCheckingSession(false); });
    }
    const expired = () => {
      setUser(null);
      setSavedFields([]);
      setAuthError("Your session expired. Please sign in again.");
    };
    window.addEventListener("leafguard:expired", expired);
    return () => {
      cancelled = true;
      window.removeEventListener("leafguard:expired", expired);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    const reload = () => fetchFields().then((fields) => {
      if (!cancelled) {
        setSavedFields(fields);
        setStorageError("");
      }
    }).catch((err) => {
      if (!cancelled) setStorageError(err.message || "Could not load fields from the database.");
    });
    reload();
    window.addEventListener("focus", reload);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", reload);
    };
  }, [isAuthenticated]);

  const persistField = async (field, id = null) => {
    try {
      const saved = id === null ? await createField(field) : await updateField(id, field);
      setSavedFields((previous) => id === null
        ? [...previous, saved]
        : previous.map((item) => item.id === id ? saved : item));
      setStorageError("");
      return saved;
    } catch (err) {
      setStorageError(err.message || "Could not save the field.");
      return null;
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
    if (!isAuthenticated) return;
    let cancelled = false;
    fetchModelStatus().then((data) => {
      if (cancelled) return;
      const available = Boolean(data.ralstonia_model_available ?? data.model_loaded);
      setRalstoniaModelAvailable(available);
      if (!available) setSelectedModel("spectral_indices");
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated]);

  const handleLogin = async (email, password) => {
    const confirmation = await confirmAction({
      title: "Sign in?",
      text: "Continue to your LeafGuard fields?",
      confirmButtonText: "Sign in",
      cancelButtonText: "Cancel",
    });
    if (!confirmation.isConfirmed) return "";

    let session;
    try {
      session = await login(email, password);
    } catch (err) {
      return err.message || "Could not sign in.";
    }
    try {
      saveToken(session.token);
    } catch (writeError) {
      return writeError.message || "Your login could not be saved in this browser.";
    }

    setAuthError("");
    setActiveView("fields");
    setUser(session.user);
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
        : "You can sign in again with your account.",
      confirmButtonText: "Log out",
      cancelButtonText: "Stay signed in",
    });
    if (!confirmation.isConfirmed) return;

    try {
      await logout();
      clearToken();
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
    setUser(null);
    setSavedFields([]);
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
    const version = analysisRequestVersionRef.current;
    const mode = selectedModel;
    fetchSavedAnalysis(field.id, mode).then(async (saved) => {
      if (version !== analysisRequestVersionRef.current || !saved) return;
      setAnalysis(saved.dashboard_result);
      setSelectedPassDate(saved.dashboard_result.latest_pass_date);
      if (saved.checked_at?.slice(0, 10) === new Date().toISOString().slice(0, 10)) return;
      setLoading(true);
      try {
        const updated = await analyzeField({
          field_id: String(field.id), geometry: field.geometry, planting_date: field.plantingDate,
          crop_type: field.crop || "potato", model_mode: mode,
        });
        if (version === analysisRequestVersionRef.current) {
          setAnalysis(updated);
            setSavedFields((fields) => fields.map((item) => item.id === field.id ? {
              ...item, latestClearPassDate: [...(updated.passes || [])].reverse().find((pass) => !pass.is_cloudy)?.date || null,
            } : item));
          setSelectedPassDate(updated.latest_pass_date);
        }
      } finally {
        if (version === analysisRequestVersionRef.current) setLoading(false);
      }
    }).catch((err) => {
      if (version === analysisRequestVersionRef.current) setError(err.message || "Could not refresh history.");
    });
  };

  const handleCreateField = async (field) => {
    const saved = await persistField(field);
    if (!saved) return false;
    handleOpenSavedField(saved);
    return true;
  };

  const handleDeleteField = async (id) => {
    try {
      await archiveField(id);
      setSavedFields((previous) => previous.filter((field) => field.id !== id));
      setStorageError("");
    } catch (err) {
      setStorageError(err.message || "Could not archive the field.");
      return false;
    }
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

    const current = savedFields.find((field) => field.id === activeFieldId);
    const saved = await persistField({
      name: fieldName.trim() || current?.name || "Field",
      crop: current?.crop || "Potato",
      geometry,
      plantingDate,
    }, activeFieldId);
    if (!saved) {
      const message = "The changes could not be saved to the database.";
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
        field_id: activeFieldId ? String(activeFieldId) : null,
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
        setSavedFields((fields) => fields.map((item) => item.id === activeFieldId ? {
          ...item, latestClearPassDate: [...(data.passes || [])].reverse().find((pass) => !pass.is_cloudy)?.date || null,
        } : item));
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

  if (checkingSession) return <main className="auth">Checking session…</main>;
  if (!isAuthenticated) {
    return <LoginPage onLogin={handleLogin} initialError={authError} />;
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
        user={user}
      />

      <main className="main">
        {activeView === "inspectors" && user.role === "admin" ? (
          <InspectorsPage fields={savedFields} />
        ) : activeView === "fields" ? (
          <FieldsPage
            fields={savedFields}
              isAdmin={user.role === "admin"}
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
              latestClearPassDate: savedFields.find((field) => field.id === activeFieldId)?.latestClearPassDate,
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
