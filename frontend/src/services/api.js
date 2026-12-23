import { API_BASE } from "../constants/indices";

const SESSION_KEY = "leafguard.token";

export const getToken = () => sessionStorage.getItem(SESSION_KEY);
export const saveToken = (token) => sessionStorage.setItem(SESSION_KEY, token);
export const clearToken = () => sessionStorage.removeItem(SESSION_KEY);

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && path !== "/api/auth/login") {
      clearToken();
      window.dispatchEvent(new Event("leafguard:expired"));
    }
    throw new Error(typeof data.detail === "string" ? data.detail : "Request failed. Check the submitted details.");
  }
  return response.status === 204 ? null : response.json();
}

export const login = (email, password) => apiRequest("/api/auth/login", {
  method: "POST", body: JSON.stringify({ email, password }),
});
export const getMe = () => apiRequest("/api/auth/me");
export const logout = () => apiRequest("/api/auth/logout", { method: "POST" });
export const listInspectors = () => apiRequest("/api/inspectors");
export const createInspector = (data) => apiRequest("/api/inspectors", {
  method: "POST", body: JSON.stringify(data),
});
export const assignInspectorFields = (id, fieldIds) => apiRequest(`/api/inspectors/${id}/fields`, {
  method: "PUT", body: JSON.stringify({ fieldIds }),
});

export const resetInspectorPassword = (id, password) => apiRequest(`/api/inspectors/${id}/password`, {
  method: "PUT", body: JSON.stringify({ password }),
});
