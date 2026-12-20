/** home.js — Laman utama (satu panggilan API: getHomeData) */
import { api } from './api.js';
import { $, $$, esc, renderShell, applySettings, cardHTML, skeletonHTML, stateHTML, errorHTML, observeReveal } from './ui.js';

renderShell('home', { heroHeader: true });

const featuredEl = $('#featured-grid');
const latestEl = $('#latest-grid');

function animateCount(el, to) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || to < 5) { el.textContent = to.toLocaleString('ms-MY'); return; }
  const start = performance.now(), dur = 1200;
  const step = (t) => {
    const p = Math.min(1, (t - start) / dur);
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString('ms-MY');
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

async function load() {
  featuredEl.innerHTML = skeletonHTML(4);
  latestEl.innerHTML = skeletonHTML(8);
  try {
    const d = await api('getHomeData');
    applySettings(d.settings);
    if (d.settings.SITE_TITLE) document.title = `${d.settings.SITE_TITLE} — ${d.settings.SCHOOL_NAME || 'SK Jalan Empat'}`;

    // Hero
    const heroUrl = d.settings.HERO_IMAGE_URL || d.heroImage;
    if (heroUrl) {
      const img = new Image();
      img.onload = () => { const bg = $('#hero-bg'); bg.style.backgroundImage = `url("${heroUrl.replace(/"/g, '%22')}")`; bg.classList.add('is-loaded'); };
      img.src = heroUrl;
    }

    // Statistik (dinamik dari Google Sheets)
    $$('[data-stat]').forEach((el) => animateCount(el, Number(d.stats[el.dataset.stat] || 0)));

    // Pilihan & terkini
    featuredEl.innerHTML = d.featured.length ? d.featured.map(cardHTML).join('')
      : stateHTML({ icon: '⭐', title: 'Belum ada karya pilihan', text: 'Karya pilihan guru akan dipaparkan di sini.' });
    latestEl.innerHTML = d.latest.length ? d.latest.map(cardHTML).join('')
      : stateHTML({ icon: '🖼️', title: 'Galeri sedang disediakan', text: 'Karya murid akan muncul di sini selepas diterbitkan oleh guru.' });

    // Kategori
    $('#category-list').innerHTML = d.categories.map((c) =>
      `<a class="chip" href="gallery.html?kategori=${encodeURIComponent(c.name)}">${esc(c.name)} <span class="count">${c.count}</span></a>`).join('')
      || '<p>Tiada kategori.</p>';

    // Tahun & kelas
    $('#year-list').innerHTML = d.years.map((y) =>
      `<a class="year-card" href="gallery.html?tahun=${y.tahun}">
        <div class="lbl">Tahun</div><div class="num">${esc(y.tahun)}</div>
        <div class="cnt">${y.count} karya · ${y.classes.length} kelas</div>
      </a>`).join('');

    // Subjek
    $('#subject-list').innerHTML = d.subjects.map((s) =>
      `<a class="subject-card" href="subject.html?kod=${encodeURIComponent(s.code)}">
        <div class="subject-icon" aria-hidden="true">${esc(s.icon || '📚')}</div>
        <h3>${esc(s.name)}</h3><span>${s.count} karya</span>
      </a>`).join('');

    observeReveal();
  } catch (err) {
    featuredEl.innerHTML = errorHTML(err.message);
    latestEl.innerHTML = '';
    $$('[data-stat]').forEach((el) => { el.textContent = '—'; });
    observeReveal();
  }
}

document.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) load(); });
load();
