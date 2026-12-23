import { apiRequest } from "./api";

const fieldRequest = (path = "", options = {}) => apiRequest(`/api/fields${path}`, options);
export const fetchFields = () => fieldRequest();
export const createField = (field) => fieldRequest("", {
  method: "POST", body: JSON.stringify(field),
});
export const updateField = (id, field) => fieldRequest(`/${id}`, {
  method: "PUT", body: JSON.stringify(field),
});
export const archiveField = (id) => fieldRequest(`/${id}`, { method: "DELETE" });
export const fetchModelStatus = () => fieldRequest("/model-status");
export const fetchSavedAnalysis = (id, mode) => fieldRequest(`/${id}/analysis?model_mode=${encodeURIComponent(mode)}`);
export const analyzeField = (payload) => fieldRequest("/analyze", {
  method: "POST", body: JSON.stringify(payload),
});
