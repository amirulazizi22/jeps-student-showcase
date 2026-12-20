/** artwork.js — Halaman butiran karya */
import { api } from './api.js';
import { $, $$, esc, renderShell, loadSettings, getParams, cardHTML, stateHTML, errorHTML, fmtDate, initials } from './ui.js';

renderShell('gallery');
loadSettings();

const root = $('#detail');
const { id } = getParams();

if (document.referrer && new URL(document.referrer).origin === location.origin && /gallery|subject|portfolio|featured|index|\/$/.test(document.referrer)) {
  $('#back-link').addEventListener('click', (e) => { e.preventDefault(); history.back(); });
}

function skeleton() {
  root.innerHTML = `<div class="art-detail" aria-hidden="true">
    <div><div class="sk-block" style="height:460px;border-radius:18px"></div></div>
    <div><div class="sk-block" style="height:22px;width:40%;border-radius:8px"></div>
      <div class="sk-block" style="height:48px;margin:1rem 0;border-radius:8px"></div>
      <div class="sk-block" style="height:160px;border-radius:12px"></div></div>
  </div>`;
}

function splitList(s) {
  return String(s || '').split(/[\n,;•]+/).map((x) => x.replace(/^[-*\d.)\s]+/, '').trim()).filter(Boolean);
}

function render(d) {
  document.title = `${d.title} — ${d.student} | JEPS Student Showcase`;
  const main = d.images[0] || {};
  const skills = splitList(d.skills);
  const studentLink = d.studentId
    ? `<a href="portfolio.html?id=${encodeURIComponent(d.studentId)}">${esc(d.student)}</a>`
    : `<span>${esc(d.student)}</span>`;

  root.innerHTML = `<article class="art-detail">
    <div class="viewer">
      <button class="viewer-main" id="viewer-main" aria-label="Besarkan imej">
        <img id="main-img" src="${esc(main.src)}" data-fallback="${esc(main.fallback)}" alt="${esc(d.title)} — imej 1 daripada ${d.images.length}">
      </button>
      ${d.images.length > 1 ? `<div class="thumbs" role="group" aria-label="Imej tambahan">
        ${d.images.map((im, i) => `<button class="thumb-btn" data-i="${i}" aria-label="Papar imej ${i + 1}" aria-current="${i === 0}">
          <img src="${esc(im.thumb)}" data-fallback="${esc(im.thumbFallback)}" alt="" loading="lazy"></button>`).join('')}
      </div>` : ''}
    </div>

    <div class="art-info">
      <span class="eyebrow">${esc(d.subject)} · ${esc(d.category)}</span>
      ${d.featured ? `<span class="chip chip--static" style="margin-left:.6rem;padding:.25rem .7rem;font-size:.75rem">★ ${esc(d.featured)}</span>` : ''}
      <h1>${esc(d.title)}</h1>
      <div class="art-by">
        <div class="avatar" aria-hidden="true">${esc(initials(d.student))}</div>
        <div><div style="font-size:.78rem;color:var(--muted)">Hasil karya</div>${studentLink}</div>
      </div>
      <dl class="meta-list">
        <div><dt>Tahun</dt><dd>Tahun ${esc(d.tahun)}</dd></div>
        <div><dt>Kelas</dt><dd>${esc(d.kelas)}</dd></div>
        <div><dt>Subjek</dt><dd><a href="subject.html?kod=${encodeURIComponent(d.subjectCode)}">${esc(d.subject)}</a></dd></div>
        <div><dt>Kategori</dt><dd><a href="gallery.html?kategori=${encodeURIComponent(d.category)}">${esc(d.category)}</a></dd></div>
        <div><dt>Tarikh penghantaran</dt><dd>${esc(fmtDate(d.created))}</dd></div>
        <div><dt>Dimuat naik</dt><dd>${esc(fmtDate(d.uploaded))}</dd></div>
      </dl>
      ${d.description ? `<div class="prose-block"><h2>Tentang Karya</h2><p>${esc(d.description)}</p></div>` : ''}
      ${d.objectives ? `<div class="prose-block"><h2>Objektif Pembelajaran</h2><p>${esc(d.objectives)}</p></div>` : ''}
      ${skills.length ? `<div class="prose-block"><h2>Kemahiran Dikembangkan</h2><div class="skill-chips">${skills.map((s) => `<span>${esc(s)}</span>`).join('')}</div></div>` : ''}
      <a href="gallery.html" class="btn btn--navy">← Kembali ke Galeri</a>
    </div>
  </article>`;

  const mainImg = $('#main-img');
  let current = 0;
  $$('.thumb-btn').forEach((b) => b.addEventListener('click', () => {
    current = Number(b.dataset.i);
    const im = d.images[current];
    mainImg.dataset.failed = '';
    mainImg.dataset.fallback = im.fallback;
    mainImg.src = im.src;
    mainImg.alt = `${d.title} — imej ${current + 1} daripada ${d.images.length}`;
    $$('.thumb-btn').forEach((x) => x.setAttribute('aria-current', String(x === b)));
  }));

  const lb = $('#lightbox'), lbImg = $('#lightbox-img');
  $('#viewer-main').addEventListener('click', () => {
    lbImg.src = mainImg.src; lbImg.alt = mainImg.alt;
    if (lb.showModal) lb.showModal(); else window.open(mainImg.src, '_blank', 'noopener');
  });
  $('#lightbox-close').addEventListener('click', () => lb.close());
  lb.addEventListener('click', (e) => { if (e.target === lb || e.target === lbImg) lb.close(); });

  if (d.related && d.related.length) {
    $('#related-section').hidden = false;
    $('#related-grid').innerHTML = d.related.map(cardHTML).join('');
  }
}

async function load() {
  if (!id) {
    root.innerHTML = stateHTML({ icon: '🖼️', title: 'Karya tidak dinyatakan', action: '<a class="btn btn--navy btn--sm" href="gallery.html">Ke Galeri</a>' });
    return;
  }
  skeleton();
  try {
    render(await api('getGalleryDetail', { id }));
  } catch (err) {
    root.innerHTML = /tidak ditemui/i.test(err.message)
      ? stateHTML({ icon: '🔒', title: 'Karya tidak ditemui', text: 'Karya ini mungkin belum diterbitkan atau telah ditarik balik.', action: '<a class="btn btn--navy btn--sm" href="gallery.html">Ke Galeri</a>' })
      : errorHTML(err.message);
  }
}

root.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) load(); });
load();
