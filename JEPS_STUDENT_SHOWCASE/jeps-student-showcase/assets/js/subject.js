/** subject.js — Showcase mengikut subjek */
import { api } from './api.js';
import { $, esc, renderShell, loadSettings, getParams, stateHTML, errorHTML, createGalleryLoader } from './ui.js';

renderShell('subject');
loadSettings();

const root = $('#sb-root');
const { kod } = getParams();

async function loadAll() {
  root.innerHTML = '<div class="subject-grid">' + Array.from({ length: 10 }, () => '<div class="skeleton"><div class="sk-media" style="height:120px"></div></div>').join('') + '</div>';
  try {
    const d = await api('getHomeData');
    root.innerHTML = d.subjects.length ? `<div class="subject-grid">${d.subjects.map((s) => `
      <a class="subject-card" href="subject.html?kod=${encodeURIComponent(s.code)}">
        <div class="subject-icon" aria-hidden="true">${esc(s.icon || '📚')}</div>
        <h3>${esc(s.name)}</h3><span>${s.count} karya</span>
      </a>`).join('')}</div>` : stateHTML({ icon: '📚', title: 'Tiada subjek aktif' });
  } catch (err) { root.innerHTML = errorHTML(err.message); }
}

async function loadOne() {
  let subject = null;
  try {
    const subjects = await api('getSubjects');
    subject = subjects.find((s) => s.code === kod);
  } catch (err) { root.innerHTML = errorHTML(err.message); return; }
  if (!subject) {
    root.innerHTML = stateHTML({ icon: '📚', title: 'Subjek tidak ditemui', action: '<a class="btn btn--navy btn--sm" href="subject.html">Semua subjek</a>' });
    return;
  }
  document.title = `${subject.name} — JEPS Student Showcase`;
  $('#sb-hero').innerHTML = `
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="index.html">Utama</a><span aria-hidden="true">/</span><a href="subject.html">Subjek</a><span aria-hidden="true">/</span><span>${esc(subject.name)}</span></nav>
    <div style="display:flex;gap:1.2rem;align-items:center;margin-top:1rem">
      <div class="subject-icon" style="width:72px;height:72px;font-size:2.2rem;background:var(--white)" aria-hidden="true">${esc(subject.icon || '📚')}</div>
      <div><span class="eyebrow">Showcase Subjek</span><h1 style="margin:.2rem 0 0">${esc(subject.name)}</h1></div>
    </div>`;
  root.innerHTML = `
    <div class="results-bar"><span id="sb-count" aria-live="polite"></span>
      <select class="select" id="sb-sort" style="width:auto" aria-label="Susunan"><option value="newest">Terbaru dahulu</option><option value="oldest">Terlama dahulu</option></select></div>
    <div class="masonry" id="sb-grid"></div>
    <div class="load-more-wrap"><button class="btn btn--navy" id="sb-more" hidden>Muat lagi karya</button></div>`;
  const loader = createGalleryLoader({
    container: $('#sb-grid'), countEl: $('#sb-count'), moreBtn: $('#sb-more'),
    getParams: () => ({ subjek: kod, sort: $('#sb-sort').value === 'oldest' ? 'oldest' : '' }),
    emptyText: 'Belum ada karya diterbitkan untuk subjek ini.'
  });
  $('#sb-sort').addEventListener('change', () => loader.reset());
  root.addEventListener('click', (e) => { if (e.target.closest('[data-reset]')) { $('#sb-sort').value = 'newest'; loader.reset(); } });
  loader.reset();
}

root.addEventListener('click', (e) => { if (e.target.closest('[data-retry]') && !$('#sb-grid')) (kod ? loadOne() : loadAll()); });
kod ? loadOne() : loadAll();
