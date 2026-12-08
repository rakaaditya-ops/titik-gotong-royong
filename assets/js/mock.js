// mock.js — Mode Contoh: dipakai selama APPS_SCRIPT_URL masih kosong.
// Kisah yang kamu kirim hanya tersimpan di browser ini (localStorage).
import { lsJSON, lsSetJSON } from './storage.js';

const K_EXTRA = 'tgr-mock-extra';
const K_REACT = 'tgr-mock-react';
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const SEED = [
  { id: 'seed0001', dibuat_pada: '2026-11-02T08:10:00.000Z', nama: 'Rani', provinsi_kode: 'SB', kota: 'Padang', sila: 5, peluk: 14,
    judul: 'Nasi bungkus dari warung Bu Ani',
    cerita: 'Tiap Jumat, warung kecil dekat kampus menyisihkan dua puluh bungkus nasi untuk siapa saja yang kehabisan uang bulanan. Tidak ada yang bertanya, tidak ada yang dicatat. Hanya ada tulisan kecil di kaca: ambil secukupnya.' },
  { id: 'seed0002', dibuat_pada: '2026-11-05T11:30:00.000Z', nama: 'Pak Dwi', provinsi_kode: 'JT', kota: 'Klaten', sila: 2, peluk: 22,
    judul: 'Giliran mengantar makan',
    cerita: 'Saat Bu Sri sakit, para tetangga membuat jadwal antar makan tanpa dikomando. Seminggu penuh, tiap sore ada yang mengetuk pintu membawa rantang. Isinya berbeda-beda, niatnya sama.' },
  { id: 'seed0003', dibuat_pada: '2026-11-09T06:45:00.000Z', nama: 'Maria', provinsi_kode: 'NT', kota: 'Ende', sila: 4, peluk: 9,
    judul: 'Rapat kampung di bawah pohon',
    cerita: 'Warga kami menentukan lokasi sumur baru dengan duduk melingkar sampai semua yang ingin bicara sudah bicara, termasuk yang paling muda. Lama, memang. Tapi tidak ada yang pulang membawa dendam.' },
  { id: 'seed0004', dibuat_pada: '2026-11-14T15:20:00.000Z', nama: 'Komang', provinsi_kode: 'BA', kota: 'Denpasar', sila: 1, peluk: 17,
    judul: 'Saling menjaga hari raya',
    cerita: 'Ketika hari besar agama kami berdekatan dengan hari raya tetangga, warga saling menyesuaikan jam ibadah dan menjaga suasana. Ada yang menyiapkan penerangan, ada yang berjaga di gang. Tanpa rapat panjang.' },
  { id: 'seed0005', dibuat_pada: '2026-11-18T19:05:00.000Z', nama: 'Andi', provinsi_kode: 'SN', kota: 'Makassar', sila: 3, peluk: 11,
    judul: 'Futsal lintas kampung',
    cerita: 'Dua kampung yang dulu sering tegang kini punya liga futsal bersama. Kapten tim gabungan dipilih bergantian. Skor kadang lupa dicatat, tapi tidak pernah lupa siapa yang membawa es teh.' },
  { id: 'seed0006', dibuat_pada: '2026-11-22T09:15:00.000Z', nama: 'Cut Nyak', provinsi_kode: 'AC', kota: 'Banda Aceh', sila: 3, peluk: 8,
    judul: 'Kenduri setelah banjir surut',
    cerita: 'Setelah banjir surut, warga dari tiga gampong menggelar kenduri di balai yang sama. Yang berbeda keyakinan ikut mengangkut piring dan menjaga parkir. Tidak ada sambutan, hanya bunyi sendok dan tawa yang akhirnya kembali.' },
  { id: 'seed0007', dibuat_pada: '2026-11-27T07:40:00.000Z', nama: 'Yosef', provinsi_kode: 'PA', kota: 'Jayapura', sila: 5, peluk: 13,
    judul: 'Hasil kebun dibagi rata',
    cerita: 'Setiap panen keladi dan sayur, mama-mama di kampung kami membagi hasil ke semua rumah, termasuk rumah guru yang baru pindah. Tidak ada timbangan, hanya mata yang adil dan tangan yang murah.' }
];

const byDateDesc = (a, b) => (a.dibuat_pada < b.dibuat_pada ? 1 : -1);

function allStories() {
  const react = lsJSON(K_REACT, {});
  return [...lsJSON(K_EXTRA, []), ...SEED]
    .map((k) => ({ ...k, peluk: (k.peluk || 0) + (react[k.id] || 0) }))
    .sort(byDateDesc);
}

export async function list(provinsi) {
  await delay(350); // meniru jaringan agar skeleton terlihat
  const kisah = allStories();
  const hitung = {};
  kisah.forEach((k) => { hitung[k.provinsi_kode] = (hitung[k.provinsi_kode] || 0) + 1; });
  return {
    kisah,
    provinsi: provinsi.map((p) => ({ ...p, jumlah_kisah: hitung[p.kode] || 0 })),
    diperbarui: new Date().toISOString()
  };
}

export async function submit(fields) {
  await delay(500);
  const id = Math.random().toString(16).slice(2, 10);
  const extra = lsJSON(K_EXTRA, []);
  extra.unshift({ id, dibuat_pada: new Date().toISOString(), nama: fields.nama || 'Warga', provinsi_kode: fields.provinsi_kode,
    kota: fields.kota, sila: fields.sila, judul: fields.judul, cerita: fields.cerita, peluk: 0 });
  lsSetJSON(K_EXTRA, extra.slice(0, 50));
  return { ok: true, id, status: 'tampil',
    pesan: 'Mode contoh: kisahmu langsung tampil, tetapi hanya tersimpan di browser ini dan belum dikirim ke Google Sheets.' };
}

export async function react(id) {
  await delay(250);
  const react = lsJSON(K_REACT, {});
  react[id] = (react[id] || 0) + 1;
  lsSetJSON(K_REACT, react);
  const k = allStories().find((s) => s.id === id);
  return { ok: true, sudah: false, peluk: k ? k.peluk : react[id] };
}
