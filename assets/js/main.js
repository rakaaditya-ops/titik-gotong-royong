// main.js — merangkai semua modul. Tidak ada logika bisnis di sini selain orkestrasi.
import { CONFIG, isMock } from './config.js';
import { getState, setState, subscribe, setFilter, getProvStats, addStory } from './store.js';
import { loadProvinsi, fetchList, readCache, getReacted } from './api.js';
import { initTheme } from './ui/theme.js';
import { initFilter } from './ui/filter.js';
import { initStories } from './ui/stories.js';
import { initForm } from './ui/form.js';
import { renderPoster, initTable, renderTable } from './ui/poster.js';
import { $, $$, toast, scrollToId, prefersReducedMotion } from './ui/util.js';

let stories, globe = null, staticProv = [], inflight = null;
let lastFetch = 0, dataFresh = false, paused = false;

/* ---------- Data ---------- */
function applyData(d) {
  const counts = {}, computed = {};
  (d.provinsi || []).forEach((p) => { counts[p.kode] = p.jumlah_kisah; });
  d.kisah.forEach((k) => { computed[k.provinsi_kode] = (computed[k.provinsi_kode] || 0) + 1; });
  const base = staticProv.length ? staticProv : (d.provinsi || []);
  const provinsi = base.map((p) => ({
    kode: p.kode, nama: p.nama, lat: p.lat, lon: p.lon,
    jumlah_kisah: Math.max(counts[p.kode] || 0, computed[p.kode] || 0)
  }));
  setState({ kisah: d.kisah, provinsi, status: 'ok' });
}

async function loadData({ force = false } = {}) {
  if (inflight) return inflight;
  inflight = (async () => {
    if (!staticProv.length) {
      staticProv = await loadProvinsi();
      if (staticProv.length && !getState().provinsi.length) setState({ provinsi: staticProv.map((p) => ({ ...p })) });
    }
    if (!force && !isMock() && !getState().kisah.length) {
      const c = readCache();
      if (c) {
        applyData(c);
        if (Date.now() - c.t < CONFIG.CACHE_FRESH_MS) { lastFetch = c.t; dataFresh = true; route(); return; }
      }
    }
    if (!getState().kisah.length) setState({ status: 'loading' });
    try {
      const d = await fetchList();
      dataFresh = true; lastFetch = Date.now();
      applyData(d);
      route();
    } catch (err) {
      console.warn('Gagal memuat data:', err);
      if (getState().kisah.length) { setState({ status: 'ok' }); toast('Menampilkan data tersimpan. Belum bisa menyegarkan.'); }
      else setState({ status: 'error' });
    }
  })().finally(() => { inflight = null; });
  return inflight;
}

/* ---------- Statistik ---------- */
const nf = new Intl.NumberFormat('id-ID');
function animateNumber(el, to) {
  const from = Number(el.dataset.v || 0);
  el.dataset.v = String(to);
  if (prefersReducedMotion() || from === to) { el.textContent = nf.format(to); return; }
  const t0 = performance.now(), dur = 700;
  (function step(now) {
    const p = Math.min(1, (now - t0) / dur);
    el.textContent = nf.format(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(step);
  })(t0);
}
function updateStats() {
  const s = getState();
  if (s.status !== 'ok' && !s.kisah.length) return;
  const sumProv = s.provinsi.reduce((a, p) => a + p.jumlah_kisah, 0);
  animateNumber($('#stat-kisah'), Math.max(s.kisah.length, sumProv));
  animateNumber($('#stat-provinsi'), s.provinsi.filter((p) => p.jumlah_kisah > 0).length);
  animateNumber($('#stat-peluk'), s.kisah.reduce((a, k) => a + k.peluk, 0));
}

/* ---------- Peta ---------- */
function refreshMap() {
  const s = getState();
  const stats = getProvStats();
  renderPoster(stats);
  renderTable(stats, s.prov);
  if (globe) globe.update(stats, { sila: s.sila, prov: s.prov });
}

function pickProvince(kode) {
  const s = getState();
  const next = s.prov === kode ? '' : kode;
  setFilter(s.sila, next);
  if (next) scrollToId('kisah');
}

function setStaticMode() {
  $('#globe-hint').textContent = 'Peta statis. Buka tabel di bawah untuk melihat jumlah kisah per provinsi.';
  $('#btn-rotasi').hidden = true;
}

function initGlobeLazy() {
  const stage = $('#globe-stage');
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) { setStaticMode(); return; }
  const io = new IntersectionObserver(async (entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    try {
      const mod = await import('./globe.js');
      globe = await mod.createGlobe({ stage, canvas: $('#globe-canvas'), tip: $('#globe-tip'), onSelect: pickProvince });
      if (!globe) { setStaticMode(); return; }
      globe.setPaused(paused);
      refreshMap();
    } catch (err) {
      console.warn('Globe tidak dimuat, memakai peta statis.', err);
      setStaticMode();
    }
  }, { rootMargin: '200px' });
  io.observe(stage);

  const btn = $('#btn-rotasi');
  btn.addEventListener('click', () => {
    paused = !paused;
    btn.setAttribute('aria-pressed', String(paused));
    if (globe) globe.setPaused(paused);
  });
}

/* ---------- Router hash (aman untuk GitHub Pages) ---------- */
function parseHash() {
  const m = location.hash.replace(/^#/, '').match(/^kisah\/([A-Za-z0-9]{1,16})$/);
  return { id: m ? m[1] : null };
}
function route() {
  if (!stories) return;
  const { id } = parseHash();
  if (id) {
    const ok = stories.openStoryDialog(id);
    if (!ok && dataFresh) {
      toast('Kisah itu tidak ditemukan atau belum disetujui.');
      history.replaceState(null, '', '#kisah');
    }
  } else if (stories.isOpen()) stories.closeDialogSilently();
}

/* ---------- Navigasi aktif & reveal ---------- */
function initNav() {
  const links = new Map($$('.site-nav__link').map((a) => [a.getAttribute('href').slice(1), a]));
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((a) => a.removeAttribute('aria-current'));
      links.get(en.target.id)?.setAttribute('aria-current', 'true');
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  links.forEach((_, id) => { const el = document.getElementById(id); if (el) io.observe(el); });
}

function initReveal() {
  if (!('IntersectionObserver' in window) || prefersReducedMotion()) return;
  document.documentElement.classList.add('reveal-ready');
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
  $$('[data-reveal]').forEach((el) => io.observe(el));
}

function showMockBanner() {
  const b = document.createElement('div');
  b.className = 'mock-banner';
  b.setAttribute('role', 'note');
  b.textContent = 'Mode contoh: Google Sheets belum terhubung. Kisah yang kamu tulis hanya tersimpan di browser ini.';
  document.body.prepend(b);
}

/* ---------- Boot ---------- */
function boot() {
  initTheme();
  initReveal();
  initNav();
  if (isMock()) showMockBanner();

  setState({ reacted: getReacted() });
  stories = initStories({ onRetry: () => { setState({ status: 'loading' }); loadData({ force: true }); } });
  initFilter();
  initForm({ onPublished: addStory });
  initTable(pickProvince);
  initGlobeLazy();

  subscribe((s, keys) => {
    if (keys.some((k) => ['kisah', 'provinsi', 'sila', 'prov'].includes(k))) refreshMap();
    if (keys.some((k) => ['kisah', 'provinsi', 'status'].includes(k))) updateStats();
  });

  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && lastFetch && Date.now() - lastFetch > 90000) loadData({ force: true });
  });

  route();
  loadData();
}

boot();
