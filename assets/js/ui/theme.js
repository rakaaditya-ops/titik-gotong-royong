// theme.js — toggle tema; theme-boot.js sudah menetapkan tema awal sebelum render.
import { $ } from './util.js';

const KEY = 'tgr-theme';

export function initTheme() {
  const btn = $('#theme-toggle');
  const root = document.documentElement;
  if (!btn) return;
  const sync = () => btn.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));

  btn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch { /* abaikan */ }
    sync();
  });

  // Ikuti pengaturan sistem selama pengguna belum memilih manual
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let saved = null;
    try { saved = localStorage.getItem(KEY); } catch { /* abaikan */ }
    if (saved === 'light' || saved === 'dark') return;
    root.dataset.theme = e.matches ? 'dark' : 'light';
    sync();
  });
  sync();
}
