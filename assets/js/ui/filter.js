// filter.js — chip filter sila + tombol "Lihat kisah sila ini".
import { getState, setFilter, subscribe } from '../store.js';
import { $$, scrollToId } from './util.js';

export function initFilter() {
  const chips = $$('.chip[data-sila]');
  const sync = () => {
    const sila = getState().sila;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(Number(c.dataset.sila) === sila)));
  };

  chips.forEach((c) => c.addEventListener('click', () => setFilter(Number(c.dataset.sila), getState().prov)));

  $$('[data-filter-sila]').forEach((b) => b.addEventListener('click', () => {
    setFilter(Number(b.dataset.filterSila), '');
    scrollToId('kisah');
  }));

  subscribe((s, keys) => { if (keys.includes('sila')) sync(); });
  sync();
}
