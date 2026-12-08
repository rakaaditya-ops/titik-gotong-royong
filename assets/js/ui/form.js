// form.js — formulir "Tulis Kisah": validasi, honeypot, optimistic UI.
import { validateStory } from '../sanitize.js';
import { submitStory } from '../api.js';
import { getState, subscribe } from '../store.js';
import { $, $$, toast } from './util.js';

const FIELD = {
  nama: '#f-nama', provinsi: '#f-provinsi', kota: '#f-kota',
  sila: 'input[name="sila"]', judul: '#f-judul', cerita: '#f-cerita'
};

export function initForm({ onPublished }) {
  const form = $('#story-form');
  if (!form) return;
  const sel = $('#f-provinsi'), btn = $('#btn-kirim'), label = btn.querySelector('.btn__label');
  const statusEl = $('#form-status'), hp = $('#f-hp'), counter = $('#cerita-count');
  let busy = false, startedAt = 0;

  /* Isi dropdown provinsi begitu daftar tersedia */
  const fillProvinces = () => {
    const list = getState().provinsi;
    if (sel.options.length > 1 || !list.length) return;
    const frag = document.createDocumentFragment();
    [...list].sort((a, b) => a.nama.localeCompare(b.nama, 'id')).forEach((p) => {
      const o = document.createElement('option');
      o.value = p.kode; o.textContent = p.nama; frag.append(o);
    });
    sel.append(frag);
  };
  fillProvinces();
  subscribe(fillProvinces);

  /* Pesan galat tepat di bawah field */
  function showError(key, msg) {
    const el = $('#err-' + key);
    if (el) { el.textContent = msg; el.hidden = false; }
    if (FIELD[key]) $$(FIELD[key]).forEach((i) => i.setAttribute('aria-invalid', 'true'));
  }
  function clearError(key) {
    const el = $('#err-' + key);
    if (el) { el.textContent = ''; el.hidden = true; }
    if (FIELD[key]) $$(FIELD[key]).forEach((i) => i.removeAttribute('aria-invalid'));
  }
  const clearAll = () => [...Object.keys(FIELD), 'tautan'].forEach(clearError);
  function focusField(key) {
    const target = key === 'tautan' ? $('#f-cerita') : $(FIELD[key]);
    target?.focus();
  }
  function setStatus(text, state) {
    statusEl.textContent = text;
    if (state) statusEl.dataset.state = state; else delete statusEl.dataset.state;
  }

  form.addEventListener('focusin', () => { if (!startedAt) startedAt = Date.now(); });
  form.addEventListener('input', (e) => {
    const name = e.target.name;
    if (!name || name === 'hp') return;
    if (name === 'cerita') counter.textContent = String(e.target.value.length);
    clearError(name === 'provinsi_kode' ? 'provinsi' : name);
    if (['nama', 'kota', 'judul', 'cerita'].includes(name)) clearError('tautan');
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    clearAll();

    const data = new FormData(form);
    const { errors, value } = validateStory(Object.fromEntries(data));
    const keys = Object.keys(errors);
    if (keys.length) {
      keys.forEach((k) => showError(k, errors[k]));
      setStatus('Ada isian yang perlu diperbaiki.', 'error');
      focusField(keys[0]);
      return;
    }

    // Honeypot terisi = bot. Pura-pura berhasil, tanpa mengirim apa pun.
    if (hp.value) {
      form.reset(); counter.textContent = '0';
      setStatus('Terima kasih.', 'ok');
      return;
    }

    busy = true;
    btn.setAttribute('aria-busy', 'true');
    label.textContent = 'Mengirim…';
    setStatus('Mengirim kisahmu…', '');

    try {
      const res = await submitStory(value, startedAt ? Date.now() - startedAt : 10000);
      if (res && res.ok) {
        form.reset(); counter.textContent = '0'; startedAt = 0;
        setStatus(res.pesan || 'Terima kasih sudah berbagi.', 'ok');
        toast(res.status === 'tampil' ? 'Kisahmu sudah tampil di peta.' : 'Kisahmu terkirim dan menunggu persetujuan.');
        if (res.status === 'tampil' && res.id && res.id !== '-') {
          onPublished({ id: res.id, dibuat_pada: new Date().toISOString(), nama: value.nama || 'Warga',
            provinsi_kode: value.provinsi_kode, kota: value.kota, sila: value.sila,
            judul: value.judul, cerita: value.cerita, peluk: 0 });
        }
      } else if (res && FIELD[res.error] || (res && res.error === 'tautan')) {
        showError(res.error, res.pesan || 'Isian ini perlu diperbaiki.');
        setStatus('Ada isian yang perlu diperbaiki.', 'error');
        focusField(res.error);
      } else {
        setStatus((res && res.pesan) || 'Kisah belum terkirim. Coba lagi sebentar lagi.', 'error');
      }
    } catch (err) {
      console.warn(err);
      setStatus('Kisah belum terkirim. Periksa sambunganmu lalu coba lagi. Isianmu tidak hilang.', 'error');
    } finally {
      busy = false;
      btn.removeAttribute('aria-busy');
      label.textContent = 'Kirim kisah';
    }
  });
}
