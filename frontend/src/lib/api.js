const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

console.log("API BASE URL =", API_BASE_URL);

export function buildApiUrl(path) {
  return `${API_BASE_URL}${path}`;
}