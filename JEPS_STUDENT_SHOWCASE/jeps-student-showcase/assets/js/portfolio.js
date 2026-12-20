/** portfolio.js — Senarai portfolio & portfolio individu (dijana automatik) */
import { api } from './api.js';
import { $, esc, renderShell, loadSettings, getParams, debounce, cardHTML, stateHTML, errorHTML, fmtMonth, initials, skeletonHTML } from './ui.js';

renderShell('portfolio');
loadSettings();

const root = $('#pf-root');
const params = getParams();

/* ---------- Portfolio individu ---------- */
async function loadOne(id) {
  root.innerHTML = `<div class="masonry">${skeletonHTML(6)}</div>`;
  try {
    const d = await api('getStudentPortfolio', { id });
    document.title = `Portfolio ${d.student.name} — JEPS Student Showcase`;
    $('#pf-hero').innerHTML = `
      <nav class="breadcrumb" aria-label="Breadcrumb"><a href="index.html">Utama</a><span aria-hidden="true">/</span><a href="portfolio.html">Portfolio</a><span aria-hidden="true">/</span><span>${esc(d.student.name)}</span></nav>
      <div class="profile" style="margin-top:1.4rem">
        <div class="avatar avatar--lg" aria-hidden="true">${esc(initials(d.student.name))}</div>
        <div>
          <span class="eyebrow">Portfolio Digital</span>
          <h1 style="margin:.3rem 0">${esc(d.student.name)}</h1>
          <p style="margin:0">Tahun ${esc(d.student.tahun)} · ${esc(d.student.kelas)} · SK Jalan Empat</p>
          <div class="profile-stats">
            <div><strong>${d.total}</strong>Karya diterbitkan</div>
            <div><strong>${d.subjects.length}</strong>Subjek</div>
            <div><strong>${d.timeline.length}</strong>Tempoh aktif</div>
          </div>
        </div>
      </div>
      <div class="chips" style="margin-top:1.6rem">${d.subjects.map((s) => `<span class="chip chip--static">${esc(s.name)} <span class="count">${s.count}</span></span>`).join('')}</div>`;

    root.innerHTML = `
      <section aria-labelledby="col-title" style="margin-bottom:4rem">
        <div class="section-head"><div><span class="eyebrow">Koleksi</span><h2 id="col-title">Koleksi Karya</h2></div></div>
        <div class="masonry">${d.items.slice().reverse().map(cardHTML).join('')}</div>
      </section>
      <section aria-labelledby="tl-title">
        <div class="section-head"><div><span class="eyebrow">Perkembangan</span><h2 id="tl-title">Garis Masa Pembelajaran</h2></div></div>
        <div class="timeline">${d.timeline.map((g) => `
          <div class="tl-group"><h3>${esc(fmtMonth(g.period))}</h3><div class="grid-cards">${g.items.map(cardHTML).join('')}</div></div>`).join('')}
        </div>
      </section>`;
  } catch (err) {
    root.innerHTML = /tidak ditemui/i.test(err.message)
      ? stateHTML({ icon: '🔒', title: 'Portfolio tidak ditemui', text: 'Portfolio ini tidak tersedia untuk paparan awam.', action: '<a class="btn btn--navy btn--sm" href="portfolio.html">Senarai portfolio</a>' })
      : errorHTML(err.message);
  }
}

/* ---------- Senarai portfolio ---------- */
let page = 1;
function listShell() {
  root.innerHTML = `
    <form class="toolbar" id="pf-filter" role="search" style="position:static">
      <div class="toolbar-row" style="grid-template-columns:2fr 1fr">
        <div class="field search-field"><label for="pf-q">Cari nama murid</label>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input class="input" id="pf-q" type="search" maxlength="60" placeholder="Nama murid"></div>
        <div class="field"><label for="pf-t">Tahun</label><select class="select" id="pf-t"><option value="">Semua</option>${[1, 2, 3, 4, 5, 6].map((t) => `<option value="${t}">Tahun ${t}</option>`).join('')}</select></div>
      </div>
    </form>
    <div class="results-bar"><span id="pf-count" aria-live="polite"></span></div>
    <div class="student-grid" id="pf-grid"></div>
    <div class="load-more-wrap"><button class="btn btn--navy" id="pf-more" hidden>Muat lagi</button></div>`;
  const reload = () => { page = 1; loadList(true); };
  $('#pf-q').addEventListener('input', debounce(reload, 400));
  $('#pf-t').addEventListener('change', reload);
  $('#pf-filter').addEventListener('submit', (e) => { e.preventDefault(); reload(); });
  $('#pf-more').addEventListener('click', () => { page++; loadList(false); });
}

function studentCard(s) {
  return `<a class="student-card" href="portfolio.html?id=${encodeURIComponent(s.id)}">
    <div class="cover">${s.cover ? `<img src="${esc(s.cover)}" data-fallback="${esc(s.coverFallback || '')}" alt="" loading="lazy">` : ''}</div>
    <div class="body"><div class="avatar" aria-hidden="true">${esc(initials(s.name))}</div>
      <div><h3>${esc(s.name)}</h3><p>Tahun ${esc(s.tahun)} · ${esc(s.kelas)} · ${s.count} karya</p></div></div>
  </a>`;
}

async function loadList(reset) {
  const grid = $('#pf-grid'), more = $('#pf-more');
  if (reset) grid.innerHTML = Array.from({ length: 8 }, () => '<div class="skeleton"><div class="sk-media" style="height:150px"></div><div class="sk-line"></div><div class="sk-line"></div></div>').join('');
  more.disabled = true;
  try {
    const d = await api('getPortfolioList', { q: $('#pf-q').value.trim(), tahun: $('#pf-t').value, page });
    if (reset) grid.innerHTML = '';
    $('#pf-count').innerHTML = `<strong>${d.total}</strong> portfolio murid`;
    if (!d.total) grid.innerHTML = stateHTML({ icon: '👩‍🎓', title: 'Tiada portfolio ditemui', text: 'Portfolio muncul apabila karya murid diterbitkan.' });
    else grid.insertAdjacentHTML('beforeend', d.items.map(studentCard).join(''));
    more.hidden = d.page >= d.pages;
  } catch (err) {
    grid.innerHTML = errorHTML(err.message);
  } finally { more.disabled = false; }
}

root.addEventListener('click', (e) => {
  if (!e.target.closest('[data-retry]')) return;
  params.id ? loadOne(params.id) : loadList(true);
});

if (params.id) loadOne(params.id);
else { listShell(); loadList(true); }
