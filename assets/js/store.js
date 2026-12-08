// store.js — state kecil + pub/sub. Satu sumber kebenaran untuk seluruh UI.
import { CONFIG } from './config.js';

const state = {
  kisah: [],          // hanya kisah berstatus "tampil"
  provinsi: [],       // {kode,nama,lat,lon,jumlah_kisah}
  status: 'loading',  // loading | ok | error
  sila: 0,            // 0 = semua
  prov: '',           // '' = semua provinsi
  visible: CONFIG.PAGE_SIZE,
  reacted: new Set()
};
const subs = new Set();

export const getState = () => state;

export function setState(patch) {
  const keys = Object.keys(patch);
  Object.assign(state, patch);
  subs.forEach((fn) => fn(state, keys));
}

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function setFilter(sila, prov) {
  setState({ sila, prov, visible: CONFIG.PAGE_SIZE });
}

export function getFiltered() {
  return state.kisah.filter((k) =>
    (!state.sila || k.sila === state.sila) && (!state.prov || k.provinsi_kode === state.prov));
}

export const getStory = (id) => state.kisah.find((k) => k.id === id);

export function updateStory(id, patch) {
  setState({ kisah: state.kisah.map((k) => (k.id === id ? { ...k, ...patch } : k)) });
}

// Optimistic UI: kisah baru langsung tampil sebelum server menyegarkan data
export function addStory(story) {
  setState({
    kisah: [story, ...state.kisah],
    provinsi: state.provinsi.map((p) =>
      p.kode === story.provinsi_kode ? { ...p, jumlah_kisah: p.jumlah_kisah + 1 } : p)
  });
}

// Statistik per provinsi untuk globe, peta statis, dan tabel
export function getProvStats() {
  const per = {};
  for (const k of state.kisah) {
    const o = (per[k.provinsi_kode] ||= { n: 0, sila: [0, 0, 0, 0, 0, 0] });
    o.n++; o.sila[k.sila]++;
  }
  return state.provinsi.map((p) => {
    const o = per[p.kode];
    const total = Math.max(p.jumlah_kisah || 0, o ? o.n : 0);
    let count = total, dom = 0;
    if (o) {
      let best = 0;
      for (let s = 1; s <= 5; s++) if (o.sila[s] > best) { best = o.sila[s]; dom = s; }
      if (state.sila) count = o.sila[state.sila];
    } else if (state.sila) count = 0;
    return { kode: p.kode, nama: p.nama, lat: p.lat, lon: p.lon, total, count, dom };
  });
}
