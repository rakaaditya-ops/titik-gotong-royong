// poster.js — peta titik statis (SVG) + tabel provinsi.
// Peta statis tampil seketika, jadi fallback bila WebGL tidak ada / reduced-motion aktif.
import { VIEW } from '../config.js';
import { $ } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const DEG = Math.PI / 180;

export function renderPoster(stats) {
  const g = document.getElementById('fallback-dots');
  if (!g) return;
  const p0 = VIEW.lat * DEG, l0 = VIEW.lon * DEG;
  const frag = document.createDocumentFragment();
  for (const s of stats) {
    const p = s.lat * DEG, dl = s.lon * DEG - l0;
    const cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(dl);
    if (cosc < 0.08) continue; // sisi belakang globe
    const x = 200 + 180 * Math.cos(p) * Math.sin(dl);
    const y = 200 - 180 * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(dl));
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x.toFixed(1));
    c.setAttribute('cy', y.toFixed(1));
    c.setAttribute('r', (s.count > 0 ? 4 + Math.sqrt(s.count) * 2.6 : 2.6).toFixed(1));
    c.setAttribute('class', 'g-dot');
    if (!s.count) c.setAttribute('fill-opacity', '0.45');
    frag.append(c);
  }
  g.replaceChildren(frag);
}

/* ---------- Tabel provinsi (urutan alfabet tetap, jadi fokus tidak hilang saat diperbarui) ---------- */
const rows = new Map();

export function initTable(onPick) {
  const body = $('#prov-body');
  if (!body) return;
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-prov]');
    if (btn) onPick(btn.dataset.prov);
  });
}

export function renderTable(stats, activeProv) {
  const body = $('#prov-body');
  if (!body || !stats.length) return;
  if (rows.size !== stats.length) {
    rows.clear();
    const frag = document.createDocumentFragment();
    [...stats].sort((a, b) => a.nama.localeCompare(b.nama, 'id')).forEach((s) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--text btn--sm';
      btn.dataset.prov = s.kode;
      btn.textContent = s.nama;
      th.append(btn);
      const td = document.createElement('td');
      td.className = 'num';
      tr.append(th, td);
      frag.append(tr);
      rows.set(s.kode, { btn, td });
    });
    body.replaceChildren(frag);
  }
  for (const s of stats) {
    const r = rows.get(s.kode);
    if (!r) continue;
    r.td.textContent = String(s.total);
    r.btn.setAttribute('aria-pressed', String(s.kode === activeProv));
  }
}
