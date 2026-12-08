// storage.js — localStorage yang tidak pernah melempar error (mode privat, kuota penuh).
export function lsGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function lsSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
export function lsJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
export function lsSetJSON(key, value) {
  return lsSet(key, JSON.stringify(value));
}
