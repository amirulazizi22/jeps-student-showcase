/** gallery.js — Galeri dengan carian, penapis, susunan, Load More & URL boleh dikongsi */
import { api } from './api.js';
import { $, esc, renderShell, loadSettings, getParams, debounce, createGalleryLoader } from './ui.js';

renderShell('gallery');
loadSettings();

const form = $('#filters');
const FIELDS = ['q', 'student', 'tahun', 'kelas', 'subjek', 'kategori', 'from', 'to', 'sort'];
let classes = [];

const readForm = () => {
  const p = {};
  FIELDS.forEach((k) => { const v = form.elements[k].value.trim(); if (v && !(k === 'sort' && v === 'newest')) p[k] = v; });
  return p;
};

const syncUrl = () => {
  const qs = new URLSearchParams(readForm()).toString();
  history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
};

const loader = createGalleryLoader({
  container: $('#gallery-grid'),
  countEl: $('#result-count'),
  moreBtn: $('#load-more'),
  getParams: readForm
});

function fillClasses() {
  const t = form.elements.tahun.value;
  const sel = form.elements.kelas;
  const current = sel.value;
  const list = classes.filter((c) => !t || c.tahun === t);
  const names = [...new Set(list.map((c) => c.name))];
  sel.innerHTML = '<option value="">Semua</option>' + names.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  if (names.includes(current)) sel.value = current;
}

function setOptions(sel, items, valueKey, labelKey) {
  sel.insertAdjacentHTML('beforeend', items.map((i) => `<option value="${esc(i[valueKey])}">${esc(i[labelKey])}</option>`).join(''));
}

async function init() {
  // Isi nilai dari URL (cth. gallery.html?subjek=MAT dari laman utama)
  const url = getParams();
  try {
    const f = await api('getFilters');
    classes = f.classes;
    setOptions(form.elements.tahun, f.years.map((y) => ({ v: y, l: `Tahun ${y}` })), 'v', 'l');
    setOptions(form.elements.subjek, f.subjects, 'code', 'name');
    setOptions(form.elements.kategori, f.categories, 'name', 'name');
  } catch { /* penapis gagal dimuat — galeri masih boleh digunakan */ }
  FIELDS.forEach((k) => { if (url[k] && form.elements[k]) form.elements[k].value = url[k]; });
  fillClasses();
  if (url.kelas) form.elements.kelas.value = url.kelas;
  if (url.from || url.to) $('#filters').classList.remove('is-collapsed');
  loader.reset();
}

const refresh = () => { syncUrl(); loader.reset(); };
const refreshDebounced = debounce(refresh, 400);

form.addEventListener('input', (e) => { if (e.target.type === 'search') refreshDebounced(); });
form.addEventListener('change', (e) => {
  if (e.target.type === 'search') return;
  if (e.target.name === 'tahun') fillClasses();
  if (e.target.name === 'from' || e.target.name === 'to') {
    const { from, to } = form.elements;
    if (from.value && to.value && from.value > to.value) { to.value = from.value; }
  }
  refresh();
});
form.addEventListener('submit', (e) => { e.preventDefault(); refresh(); });
form.addEventListener('reset', () => setTimeout(() => { fillClasses(); refresh(); }, 0));

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-reset]')) form.reset();
});

const toggle = $('#toggle-more');
if (matchMedia('(max-width: 640px)').matches) form.classList.add('is-collapsed');
toggle.addEventListener('click', () => {
  const collapsed = form.classList.toggle('is-collapsed');
  toggle.setAttribute('aria-expanded', String(!collapsed));
});

init();
