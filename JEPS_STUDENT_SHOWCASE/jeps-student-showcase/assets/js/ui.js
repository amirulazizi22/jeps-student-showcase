/**
 * ui.js — Komponen UI dikongsi: header/footer, kad karya, skeleton, keadaan kosong/ralat, utiliti
 * Semua data dinamik di-escape sebelum dimasukkan ke HTML.
 */
import { api } from './api.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function getParams() { return Object.fromEntries(new URLSearchParams(location.search)); }

export function debounce(fn, ms = 350) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

const BULAN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
const BULAN_PENUH = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export function fmtDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
  return m ? `${Number(m[3])} ${BULAN[Number(m[2]) - 1]} ${m[1]}` : (s || '—');
}
export function fmtMonth(ym) {
  const m = /^(\d{4})-(\d{2})/.exec(ym || '');
  return m ? `${BULAN_PENUH[Number(m[2]) - 1]} ${m[1]}` : ym;
}

export function initials(name) {
  return String(name || '?').split(/\s+/).filter((w) => !/^(bin|binti|bt|a\/l|a\/p)$/i.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

export const ICON = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  arrow: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7"/></svg>',
  back: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 12H5M11 19l-7-7 7-7"/></svg>',
  images: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>'
};

/* ---------------- Kad karya ---------------- */
export function cardHTML(it) {
  const cls = `Tahun ${esc(it.tahun)} ${esc(it.kelas)}`;
  return `<article class="art-card">
    <a href="artwork.html?id=${encodeURIComponent(it.id)}" aria-label="${esc(it.title)} oleh ${esc(it.student)}">
      <div class="art-card__media">
        <img src="${esc(it.thumb)}" data-fallback="${esc(it.thumbFallback || '')}" alt="${esc(it.title)}" loading="lazy" decoding="async">
        ${it.featured ? `<span class="art-card__badge">★ ${esc(it.featured)}</span>` : ''}
        ${it.imageCount > 1 ? `<span class="art-card__count">${ICON.images} ${it.imageCount}</span>` : ''}
        <div class="art-card__overlay">Lihat karya →</div>
      </div>
      <div class="art-card__body">
        <span class="art-card__tag">${esc(it.subject)} · ${esc(it.category)}</span>
        <h3 class="art-card__title">${esc(it.title)}</h3>
        <p class="art-card__meta"><strong>${esc(it.student)}</strong> · ${cls}</p>
      </div>
    </a>
  </article>`;
}

export function skeletonHTML(n = 8) {
  return Array.from({ length: n }, () => '<div class="skeleton" aria-hidden="true"><div class="sk-media"></div><div class="sk-line"></div><div class="sk-line"></div></div>').join('');
}

export function stateHTML({ icon = '🎨', title, text = '', action = '' }) {
  return `<div class="state" role="status"><div class="state-icon" aria-hidden="true">${icon}</div><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${action}</div>`;
}

export function errorHTML(message) {
  return stateHTML({ icon: '⚠️', title: 'Maaf, data tidak dapat dimuatkan', text: message, action: '<button class="btn btn--navy btn--sm" data-retry>Cuba lagi</button>' });
}

/** Imej Drive: jika URL utama gagal, cuba URL sandaran sekali */
function setupImageFallback() {
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img.tagName !== 'IMG') return;
    if (img.dataset.fallback && !img.dataset.failed) {
      img.dataset.failed = '1';
      img.src = img.dataset.fallback;
    } else {
      img.style.opacity = '0';
    }
  }, true);
}

export function toast(msg, ms = 3200) {
  let t = $('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
  t.textContent = msg;
  requestAnimationFrame(() => t.classList.add('is-visible'));
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('is-visible'), ms);
}

/* ---------------- Header & footer ---------------- */
const NAV = [
  ['index.html', 'Utama', 'home'],
  ['gallery.html', 'Galeri', 'gallery'],
  ['featured.html', 'Karya Pilihan', 'featured'],
  ['subject.html', 'Subjek', 'subject'],
  ['portfolio.html', 'Portfolio Murid', 'portfolio']
];

export function renderShell(active, { heroHeader = false } = {}) {
  setupImageFallback();
  const header = $('#site-header');
  if (header) {
    header.className = `site-header${heroHeader ? ' is-hero' : ''}`;
    header.innerHTML = `<div class="container header-inner">
      <a class="brand" href="index.html" aria-label="JEPS Student Showcase — laman utama">
        <img class="brand-logo" src="assets/images/logo-sk-jalan-empat.png" alt="Logo SK Jalan Empat" width="52" height="44">
        <span class="brand-text"><strong>JEPS</strong><small>Student Showcase</small></span>
      </a>
      <button class="nav-toggle" aria-label="Buka menu" aria-expanded="false" aria-controls="main-nav"><span></span><span></span><span></span></button>
      <nav class="nav" id="main-nav" aria-label="Navigasi utama">
        ${NAV.map(([href, label, key]) => `<a href="${href}"${key === active ? ' aria-current="page"' : ''}>${label}</a>`).join('')}
      </nav>
    </div>`;
    const toggle = $('.nav-toggle', header), nav = $('.nav', header);
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
      nav.classList.toggle('is-open', open);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('is-open')) toggle.click(); });
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
  }

  const footer = $('#site-footer');
  if (footer) {
    footer.className = 'site-footer';
    footer.innerHTML = `<div class="container">
      <div class="footer-grid">
        <div>
          <div class="school-id school-id--footer">
            <img src="assets/images/logo-sk-jalan-empat.png" alt="Logo Sekolah Kebangsaan Jalan Empat" width="88" height="74">
            <div><strong>SEKOLAH KEBANGSAAN JALAN EMPAT</strong><span>Cikgu AMIRUL AZIZI AMER</span></div>
          </div>
          <p class="footer-quote" data-s="TAGLINE">Every Student Has a Story to Tell.</p>
          <p data-s="SUB_TAGLINE">Showcasing Creativity, Celebrating Learning, Inspiring Excellence.</p>
        </div>
        <div><h4>Terokai</h4><ul class="footer-links">${NAV.map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join('')}</ul></div>
        <div><h4>Sekolah</h4><ul class="footer-links">
          <li data-s="SCHOOL_NAME">Sekolah Kebangsaan Jalan Empat</li>
          <li data-s="SCHOOL_ADDRESS">Bandar Baru Bangi, Selangor</li>
          <li id="footer-email"></li>
        </ul></div>
      </div>
      <div class="footer-bottom"><span>© ${new Date().getFullYear()} <span data-s="SCHOOL_NAME">SK Jalan Empat</span>. Hak cipta karya milik murid masing-masing.</span><a href="admin/index.html">Log masuk guru</a></div>
    </div>`;
  }
}

/** Isi teks footer/laman dari tetapan Google Sheets */
export function applySettings(s) {
  if (!s) return;
  $$('[data-s]').forEach((el) => { if (s[el.dataset.s]) el.textContent = s[el.dataset.s]; });
  const em = $('#footer-email');
  if (em && s.CONTACT_EMAIL) em.innerHTML = `<a href="mailto:${esc(s.CONTACT_EMAIL)}">${esc(s.CONTACT_EMAIL)}</a>`;
}

export async function loadSettings() {
  try { const s = await api('getSettings'); applySettings(s); return s; } catch { return null; }
}

/** Animasi muncul ketika skrol */
export function observeReveal(root = document) {
  const els = $$('.reveal:not(.is-visible)', root);
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('is-visible')); return; }
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); }
  }), { rootMargin: '0px 0px -60px 0px' });
  els.forEach((e) => io.observe(e));
}

/**
 * Pemuat galeri boleh guna semula (masonry + Load More)
 * opts: { container, countEl, moreBtn, getParams, action }
 */
export function createGalleryLoader({ container, countEl, moreBtn, getParams: gp, action = 'getPublicGallery', emptyText }) {
  let page = 1, pages = 1, loading = false, token = 0;

  async function load(reset) {
    if (loading && !reset) return;
    const my = ++token;
    loading = true;
    if (reset) { page = 1; container.innerHTML = skeletonHTML(8); container.setAttribute('aria-busy', 'true'); }
    moreBtn && (moreBtn.disabled = true, moreBtn.textContent = 'Memuatkan…');
    try {
      const data = await api(action, { ...gp(), page });
      if (my !== token) return;
      if (reset) container.innerHTML = '';
      pages = data.pages;
      if (countEl) countEl.innerHTML = `<strong>${data.total}</strong> karya ditemui`;
      if (!data.total) {
        container.innerHTML = stateHTML({ icon: '🔍', title: 'Tiada karya ditemui', text: emptyText || 'Cuba ubah kata kunci atau tetapkan semula penapis.', action: '<button class="btn btn--outline btn--sm" data-reset>Tetapkan semula penapis</button>' });
      } else {
        container.insertAdjacentHTML('beforeend', data.items.map(cardHTML).join(''));
      }
      if (moreBtn) {
        moreBtn.hidden = page >= pages || !data.total;
        moreBtn.disabled = false;
        moreBtn.textContent = 'Muat lagi karya';
      }
    } catch (err) {
      if (my !== token) return;
      if (reset) container.innerHTML = errorHTML(err.message);
      else toast(err.message);
      if (moreBtn) { moreBtn.disabled = false; moreBtn.textContent = 'Muat lagi karya'; }
      if (countEl && reset) countEl.textContent = '';
    } finally {
      if (my === token) { loading = false; container.removeAttribute('aria-busy'); }
    }
  }

  moreBtn && moreBtn.addEventListener('click', () => { if (page < pages) { page++; load(false); } });
  container.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) load(true); });
  return { reset: () => load(true) };
}
