// sanitize.js — pembersihan & validasi di sisi klien.
// Pertahanan utama tetap di server (Code.gs); ini lapisan tambahan + UX.
export const LIMIT = { nama: 40, kota: 60, judul: 80, cerita: 600, judulMin: 3, ceritaMin: 20 };

const LINK_RE = /(https?:\/\/|www\.)|\b(t\.me|bit\.ly|wa\.me)\b/i;

export function clean(value, max, multiline = false) {
  let s = String(value ?? '').normalize('NFC');
  s = s.replace(/\r\n?/g, '\n')
       .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '');
  s = s.replace(/<[^>]*>/g, '').replace(/[<>]/g, '');
  s = multiline
    ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n')
    : s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

export function validateStory(raw) {
  const value = {
    nama: clean(raw.nama, LIMIT.nama),
    provinsi_kode: String(raw.provinsi_kode || '').toUpperCase(),
    kota: clean(raw.kota, LIMIT.kota),
    sila: Number(raw.sila) || 0,
    judul: clean(raw.judul, LIMIT.judul),
    cerita: clean(raw.cerita, LIMIT.cerita, true)
  };
  // Urutan kunci = urutan field di formulir (fokus pindah ke yang pertama)
  const errors = {};
  if (!value.provinsi_kode) errors.provinsi = 'Pilih provinsi dari daftar.';
  if (!(value.sila >= 1 && value.sila <= 5)) errors.sila = 'Pilih salah satu dari lima sila.';
  if (value.judul.length < LIMIT.judulMin) errors.judul = `Judul minimal ${LIMIT.judulMin} karakter.`;
  if (value.cerita.length < LIMIT.ceritaMin) errors.cerita = `Ceritanya terlalu singkat. Tulis minimal ${LIMIT.ceritaMin} karakter.`;
  if (LINK_RE.test(`${value.nama} ${value.kota} ${value.judul} ${value.cerita}`)) {
    errors.tautan = 'Demi keamanan, tautan tidak diperbolehkan di dalam kisah.';
  }
  return { errors, value };
}

// Data dari server dianggap tidak tepercaya: bentuk ulang & bersihkan lagi.
export function normalizeStory(k) {
  if (!k || typeof k !== 'object') return null;
  const id = String(k.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
  const sila = Number(k.sila);
  const prov = String(k.provinsi_kode || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  const judul = clean(k.judul, LIMIT.judul);
  const cerita = clean(k.cerita, LIMIT.cerita, true);
  if (!id || !(sila >= 1 && sila <= 5) || Math.floor(sila) !== sila || prov.length !== 2 || !judul || !cerita) return null;
  return {
    id,
    dibuat_pada: String(k.dibuat_pada || '').slice(0, 40),
    nama: clean(k.nama, LIMIT.nama) || 'Warga',
    provinsi_kode: prov,
    kota: clean(k.kota, LIMIT.kota),
    sila, judul, cerita,
    peluk: Math.max(0, Math.floor(Number(k.peluk) || 0))
  };
}

export function normalizeProv(p) {
  if (!p || typeof p !== 'object') return null;
  const kode = String(p.kode || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  const lat = Number(p.lat), lon = Number(p.lon);
  if (kode.length !== 2 || !isFinite(lat) || !isFinite(lon)) return null;
  return { kode, nama: clean(p.nama, 60) || kode, lat, lon, jumlah_kisah: Math.max(0, Math.floor(Number(p.jumlah_kisah) || 0)) };
}

let fmt;
export function formatDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  fmt ??= new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  return fmt.format(d);
}
