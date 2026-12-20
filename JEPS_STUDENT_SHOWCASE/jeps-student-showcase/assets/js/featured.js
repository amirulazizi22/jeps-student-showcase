/** featured.js — Karya pilihan mengikut koleksi (dikawal oleh admin) */
import { api } from './api.js';
import { $, esc, renderShell, loadSettings, getParams, cardHTML, stateHTML, errorHTML, skeletonHTML } from './ui.js';

renderShell('featured');
loadSettings();

const root = $('#fx-root');
const chips = $('#fx-chips');
let active = getParams().collection || '';

async function load() {
  root.innerHTML = `<div class="masonry">${skeletonHTML(8)}</div>`;
  try {
    const d = await api('getFeaturedWorks');
    const groups = d.collections;
    chips.innerHTML = groups.length > 1 ? [`<a class="chip" href="featured.html" ${!active ? 'aria-current="true" style="border-color:var(--gold)"' : ''}>Semua <span class="count">${d.items.length}</span></a>`]
      .concat(groups.map((g) => `<a class="chip" href="featured.html?collection=${encodeURIComponent(g.name)}" ${active === g.name ? 'aria-current="true" style="border-color:var(--gold)"' : ''}>${esc(g.name)} <span class="count">${g.items.length}</span></a>`)).join('') : '';
    const shown = active ? groups.filter((g) => g.name === active) : groups;
    root.innerHTML = shown.length ? shown.map((g) => `
      <section class="feature-group" aria-label="${esc(g.name)}">
        <h2>${esc(g.name)}</h2>
        <div class="masonry">${g.items.map(cardHTML).join('')}</div>
      </section>`).join('')
      : stateHTML({ icon: '⭐', title: 'Belum ada karya pilihan', text: 'Guru akan memilih karya terbaik untuk dipaparkan di sini.', action: '<a class="btn btn--navy btn--sm" href="gallery.html">Lihat semua karya</a>' });
  } catch (err) { root.innerHTML = errorHTML(err.message); }
}

root.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) load(); });
load();
