// stories.js — daftar kartu kisah, dialog baca-utuh, reaksi (optimistic UI).
// Semua teks pengguna ditulis lewat textContent, tidak pernah innerHTML.
import { SILA } from '../config.js';
import { getState, setState, subscribe, getFiltered, getStory, updateStory, setFilter } from '../store.js';
import { formatDate } from '../sanitize.js';
import { reactStory, markReacted, unmarkReacted } from '../api.js';
import { CONFIG } from '../config.js';
import { $, svgIcon, toast } from './util.js';

export function initStories({ onRetry }) {
  const list = $('#story-list'), tpl = $('#tpl-story');
  const emptyBox = $('#story-empty'), errorBox = $('#story-error');
  const btnRetry = $('#btn-coba-lagi'), btnMore = $('#btn-muat-lagi'), statusEl = $('#filter-status');
  const dlg = $('#story-dialog'), dlgBadge = $('#dlg-badge'), dlgTitle = $('#dlg-title');
  const dlgMeta = $('#dlg-meta'), dlgBody = $('#dlg-body'), dlgReact = $('#dlg-react');
  const dlgCount = $('#dlg-count'), dlgShare = $('#dlg-share'), dlgClose = $('#dlg-close');

  const skeletons = [...list.children].map((n) => n.cloneNode(true));
  const nodes = new Map();
  let renderedIds = [], showingSkeleton = true, statusKey = '', pushed = false;

  const provName = (kode) => getState().provinsi.find((p) => p.kode === kode)?.nama || kode;
  const place = (k) => [k.kota, provName(k.provinsi_kode)].filter(Boolean).join(', ');
  const field = (root, name) => root.querySelector(`[data-field="${name}"]`);

  /* ---------- Render daftar ---------- */
  function render() {
    const s = getState();
    const loading = s.status === 'loading' && !s.kisah.length;
    const failed = s.status === 'error' && !s.kisah.length;
    list.setAttribute('aria-busy', String(loading));
    errorBox.hidden = !failed;

    if (loading) {
      if (!showingSkeleton) {
        list.replaceChildren(...skeletons.map((n) => n.cloneNode(true)));
        showingSkeleton = true; nodes.clear(); renderedIds = [];
      }
      emptyBox.hidden = true; btnMore.hidden = true; setStatus('', false);
      return;
    }
    if (failed) {
      clearList(); emptyBox.hidden = true; btnMore.hidden = true; setStatus('', false);
      return;
    }

    const items = getFiltered();
    const shown = items.slice(0, s.visible);
    emptyBox.hidden = items.length > 0;
    if (items.length) syncList(shown); else clearList();
    btnMore.hidden = items.length <= shown.length;

    const parts = [`Menampilkan ${items.length} kisah`];
    if (s.sila) parts.push(`untuk sila ${SILA[s.sila].roman} (${SILA[s.sila].nama})`);
    if (s.prov) parts.push(`dari ${provName(s.prov)}`);
    setStatus(parts.join(' ') + '.', Boolean(s.sila || s.prov));
  }

  function clearList() {
    list.replaceChildren(); nodes.clear(); renderedIds = []; showingSkeleton = false;
  }

  // Hanya menambah / memperbarui kartu yang perlu, agar fokus keyboard tidak hilang
  function syncList(shown) {
    const ids = shown.map((k) => k.id);
    const isPrefix = !showingSkeleton && renderedIds.length <= ids.length && renderedIds.every((id, i) => id === ids[i]);
    if (!isPrefix) { list.replaceChildren(); nodes.clear(); renderedIds = []; }
    showingSkeleton = false;
    const reacted = getState().reacted;
    const frag = document.createDocumentFragment();
    shown.forEach((k, i) => {
      if (i < renderedIds.length) paintReaction(nodes.get(k.id), k, reacted);
      else { const li = buildCard(k, reacted); nodes.set(k.id, li); frag.append(li); }
    });
    renderedIds = ids;
    list.append(frag);
  }

  function setStatus(text, clearable) {
    const key = text + '|' + clearable;
    if (key === statusKey) return;
    statusKey = key;
    statusEl.replaceChildren();
    if (!text) return;
    statusEl.append(document.createTextNode(text));
    if (clearable) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn--text btn--sm'; b.textContent = 'Hapus saringan';
      b.addEventListener('click', () => setFilter(0, ''));
      statusEl.append(b);
    }
  }

  function buildCard(k, reacted) {
    const li = tpl.content.firstElementChild.cloneNode(true);
    const meta = SILA[k.sila];
    li.dataset.id = k.id;
    li.dataset.sila = String(k.sila);
    li.classList.add('is-new');
    li.querySelector('[data-glyph]').setAttribute('href', '#g-sila-' + k.sila);
    field(li, 'roman').textContent = meta.roman;
    field(li, 'silaNama').textContent = meta.nama;
    field(li, 'tempat').textContent = place(k);
    field(li, 'judul').textContent = k.judul;
    field(li, 'cerita').textContent = k.cerita;
    field(li, 'nama').textContent = k.nama;
    const t = field(li, 'waktu');
    t.textContent = formatDate(k.dibuat_pada);
    if (!isNaN(Date.parse(k.dibuat_pada))) t.setAttribute('datetime', k.dibuat_pada);
    li.querySelector('[data-action="open"]').setAttribute('aria-label', `Baca utuh: ${k.judul}`);
    paintReaction(li, k, reacted);
    return li;
  }

  function paintReaction(li, k, reacted) {
    if (!li) return;
    const btn = li.querySelector('[data-action="react"]');
    btn.setAttribute('aria-pressed', String(reacted.has(k.id)));
    btn.setAttribute('aria-label', `Saya merasa ini, ${k.peluk} orang. ${k.judul}`);
    field(li, 'peluk').textContent = String(k.peluk);
  }

  /* ---------- Interaksi kartu ---------- */
  list.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    const id = btn?.closest('.story-card')?.dataset.id;
    if (!btn || !id) return;
    if (btn.dataset.action === 'open') {
      const target = '#kisah/' + id;
      pushed = true;
      if (location.hash === target) openStoryDialog(id); else location.hash = target;
    } else react(id);
  });

  btnRetry.addEventListener('click', onRetry);
  btnMore.addEventListener('click', () => {
    const first = renderedIds.length;
    setState({ visible: getState().visible + CONFIG.PAGE_SIZE });
    const li = nodes.get(renderedIds[first]);
    if (li) { li.tabIndex = -1; li.focus(); } // fokus pindah ke kartu baru pertama
  });

  /* ---------- Reaksi (optimistic) ---------- */
  function setReacted(id, on) {
    const set = new Set(getState().reacted);
    if (on) set.add(id); else set.delete(id);
    setState({ reacted: set });
    if (on) markReacted(id); else unmarkReacted(id);
  }

  function pop(id) {
    const hearts = [nodes.get(id)?.querySelector('.icon--heart')];
    if (dlg.open && dlg.dataset.id === id) hearts.push(dlgReact.querySelector('.icon--heart'));
    hearts.forEach((h) => {
      if (!h) return;
      h.classList.add('is-pop');
      h.addEventListener('animationend', () => h.classList.remove('is-pop'), { once: true });
    });
  }

  async function react(id) {
    const k = getStory(id);
    if (!k) return;
    if (getState().reacted.has(id)) { toast('Kamu sudah merasakan ini. Terima kasih.'); return; }
    const before = k.peluk;
    setReacted(id, true);
    updateStory(id, { peluk: before + 1 });
    pop(id);
    try {
      const res = await reactStory(id);
      if (!res || res.ok !== true) throw new Error((res && res.error) || 'gagal');
      if (typeof res.peluk === 'number') updateStory(id, { peluk: res.peluk });
    } catch (err) {
      console.warn(err);
      setReacted(id, false);
      updateStory(id, { peluk: before });
      toast('Reaksimu belum terkirim. Coba lagi sebentar lagi.');
    }
  }

  /* ---------- Dialog ---------- */
  function paintDialogReaction() {
    if (!dlg.open) return;
    const k = getStory(dlg.dataset.id);
    if (!k) return;
    dlgReact.setAttribute('aria-pressed', String(getState().reacted.has(k.id)));
    dlgCount.textContent = String(k.peluk);
  }

  function openStoryDialog(id) {
    const k = getStory(id);
    if (!k) return false;
    const meta = SILA[k.sila];
    dlg.dataset.id = id;
    dlgBadge.dataset.sila = String(k.sila);
    const label = document.createElement('span');
    label.textContent = `${meta.roman} ${meta.nama}`;
    dlgBadge.replaceChildren(svgIcon('g-sila-' + k.sila), label);
    dlgTitle.textContent = k.judul;
    dlgMeta.textContent = [place(k), `Oleh ${k.nama}`, formatDate(k.dibuat_pada)].filter(Boolean).join(' · ');
    dlgBody.textContent = k.cerita;
    paintDialogReaction();
    if (!dlg.open) dlg.showModal();
    return true;
  }

  dlgClose.addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // klik latar
  dlgReact.addEventListener('click', () => react(dlg.dataset.id));
  dlgShare.addEventListener('click', async () => {
    const url = location.href.split('#')[0] + '#kisah/' + dlg.dataset.id;
    try { await navigator.clipboard.writeText(url); toast('Tautan disalin.'); }
    catch { toast('Tidak bisa menyalin otomatis. Salin dari bilah alamat browser.'); }
  });

  // Saat dialog tertutup (tombol / Esc / klik latar), rapikan riwayat browser
  dlg.addEventListener('close', () => {
    if (!/^#kisah\//.test(location.hash)) { pushed = false; return; }
    if (pushed) { pushed = false; history.back(); }
    else history.replaceState(null, '', '#kisah');
  });

  subscribe(() => { render(); paintDialogReaction(); });
  render();

  return {
    openStoryDialog,
    isOpen: () => dlg.open,
    closeDialogSilently: () => { if (dlg.open) dlg.close(); }
  };
}
