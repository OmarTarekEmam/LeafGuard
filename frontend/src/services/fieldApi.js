import { API_BASE } from "../constants/indices";

export async function fetchModelStatus() {
  const res = await fetch(`${API_BASE}/api/fields/model-status`);
  if (!res.ok) {
    throw new Error("Unable to fetch model status");
  }
  return res.json();
}

export async function analyzeField(payload) {
  const res = await fetch(`${API_BASE}/api/fields/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || "Satellite analysis failed.");
  }
  return data;
}