// api.js — fetch ke Apps Script + cache + Mode Contoh.
// POST memakai text/plain agar tidak memicu preflight CORS.
import { CONFIG, isMock } from './config.js';
import { normalizeStory, normalizeProv } from './sanitize.js';
import { lsGet, lsSet, lsJSON, lsSetJSON } from './storage.js';
import * as mock from './mock.js';

const KEY = { cache: 'tgr-cache-v1', client: 'tgr-client', reacted: 'tgr-reacted' };

/* ---------- ID anonim perangkat ---------- */
let memId = null;
export function getClientId() {
  const saved = lsGet(KEY.client);
  if (saved && /^[A-Za-z0-9_-]{8,64}$/.test(saved)) return saved;
  if (memId) return memId;
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  memId = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  lsSet(KEY.client, memId);
  return memId;
}

/* ---------- Daftar provinsi (statis) ---------- */
let provPromise = null;
export function loadProvinsi() {
  provPromise ??= fetch(new URL('../data/provinsi.json', import.meta.url))
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((list) => list.map(normalizeProv).filter(Boolean))
    .catch((err) => { console.warn('provinsi.json gagal dimuat', err); provPromise = null; return []; });
  return provPromise;
}

/* ---------- Cache ---------- */
export function readCache() {
  const o = lsJSON(KEY.cache, null);
  if (o && Array.isArray(o.kisah) && Date.now() - o.t < CONFIG.CACHE_MAX_AGE_MS) return o;
  return null;
}
function writeCache(data) { lsSetJSON(KEY.cache, { t: Date.now(), ...data }); }

/* ---------- Reaksi yang sudah diberikan perangkat ini ---------- */
export const getReacted = () => new Set(lsJSON(KEY.reacted, []));
export function markReacted(id) {
  const arr = lsJSON(KEY.reacted, []);
  if (!arr.includes(id)) arr.push(id);
  lsSetJSON(KEY.reacted, arr.slice(-500));
}
export function unmarkReacted(id) {
  lsSetJSON(KEY.reacted, lsJSON(KEY.reacted, []).filter((x) => x !== id));
}

/* ---------- Jaringan ---------- */
function normalizeList(j) {
  return {
    kisah: (j.kisah || []).map(normalizeStory).filter(Boolean),
    provinsi: (j.provinsi || []).map(normalizeProv).filter(Boolean),
    diperbarui: String(j.diperbarui || '')
  };
}

async function request(url, init) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.TIMEOUT_MS);
  try {
    const res = await fetch(url, { redirect: 'follow', credentials: 'omit', signal: ctrl.signal, ...init });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}

export async function fetchList() {
  if (isMock()) return normalizeList(await mock.list(await loadProvinsi()));
  const json = await request(CONFIG.APPS_SCRIPT_URL.trim() + '?action=list');
  if (!json || json.ok !== true || !Array.isArray(json.kisah)) throw new Error('format_tidak_dikenal');
  const data = normalizeList(json);
  writeCache(data);
  return data;
}

function post(payload) {
  return request(CONFIG.APPS_SCRIPT_URL.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // sengaja BUKAN application/json
    body: JSON.stringify({ ...payload, client_id: getClientId() })
  });
}

export async function submitStory(fields, elapsedMs) {
  if (isMock()) return mock.submit(fields);
  return post({ action: 'submit', ...fields, hp: '', t: elapsedMs });
}

export async function reactStory(id) {
  if (isMock()) return mock.react(id);
  return post({ action: 'react', kisah_id: id, hp: '' });
}
