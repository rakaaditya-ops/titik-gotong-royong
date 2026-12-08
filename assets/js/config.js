// config.js — satu-satunya file yang perlu kamu edit setelah deploy Apps Script.
export const CONFIG = {
  // Tempel URL Web App Apps Script (berakhiran /exec).
  // Dibiarkan kosong = MODE CONTOH (data lokal, tanpa Google Sheets).
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbx12VKrJNmui0OZdKrYLFadPtsqsRo6NbzvpjITjy5B9uHQg-bmUDiwUis05i4P/exec',

  PAGE_SIZE: 9,
  TIMEOUT_MS: 12000,
  CACHE_FRESH_MS: 2 * 60 * 1000,          // cache < 2 menit: tidak perlu ke jaringan
  CACHE_MAX_AGE_MS: 24 * 60 * 60 * 1000,  // cache > 24 jam dibuang
  THREE_URL: 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js'
};

// Titik pandang awal globe (tengah Nusantara)
export const VIEW = { lat: -2.3, lon: 118 };

export const SILA = {
  1: { roman: 'I',   nama: 'Ketuhanan' },
  2: { roman: 'II',  nama: 'Kemanusiaan' },
  3: { roman: 'III', nama: 'Persatuan' },
  4: { roman: 'IV',  nama: 'Kerakyatan' },
  5: { roman: 'V',   nama: 'Keadilan' }
};

export function isMock() {
  return !/^https:\/\/script\.google\.com\/.+\/exec$/.test(String(CONFIG.APPS_SCRIPT_URL).trim());
}
