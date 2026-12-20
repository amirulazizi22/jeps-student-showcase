/** admin/settings.js — Tetapan laman, kelas, subjek, kategori & pentadbir */
import { $, $$, esc, requireAuth, mountShell, adminApi, toast, hasRole, activeBadge, loadingRows, emptyRow, confirmDialog, openModal, formData } from './core.js';

const user = requireAuth('ADMIN');
const panel = $('#panel');

if (user) {
  mountShell('settings', 'Tetapan & Rujukan');
  $('#tab-admins').hidden = !hasRole(user, 'SUPER_ADMIN');
  const initial = location.hash.replace('#', '') || 'site';
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));
  openTab($(`[data-tab="${initial}"]:not([hidden])`) ? initial : 'site');
}

function openTab(key) {
  $$('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === key)));
  history.replaceState(null, '', `#${key}`);
  if (key === 'site') return siteTab();
  if (key === 'admins') return refTab(ADMIN_CFG);
  return refTab(REF[key]);
}

/* ---------------- Tetapan laman ---------------- */
const LABELS = {
  SITE_TITLE: ['Tajuk laman', 'input'], TAGLINE: ['Tagline utama', 'input'], SUB_TAGLINE: ['Tagline sokongan', 'input'],
  INTRO: ['Pengenalan (hero)', 'textarea'], SCHOOL_NAME: ['Nama sekolah', 'input'], SCHOOL_ADDRESS: ['Alamat ringkas', 'input'],
  CONTACT_EMAIL: ['Emel hubungan (footer)', 'input'], HERO_IMAGE_URL: ['URL imej hero (https://…) — kosongkan untuk guna karya pilihan', 'input'],
  ITEMS_PER_PAGE: ['Bilangan karya setiap halaman galeri (6–48)', 'input'], FEATURED_COLLECTIONS: ['Koleksi karya pilihan (pisahkan dengan koma)', 'textarea']
};

async function siteTab() {
  panel.innerHTML = '<div class="card"><div class="skel"></div><div class="skel" style="margin-top:1rem;width:60%"></div></div>';
  try {
    const d = await adminApi('getSettingsAdmin');
    panel.innerHTML = `<form class="card" id="site-form" novalidate>
      <div class="card-head"><h2>Tetapan laman awam</h2><span class="cell-sub">Disimpan dalam DATA_TETAPAN</span></div>
      <div class="grid-2">${d.keys.map((k) => {
        const [label, type] = LABELS[k] || [k, 'input'];
        const v = esc(d.settings[k] || '');
        return `<div class="field" ${type === 'textarea' ? 'style="grid-column:1/-1"' : ''}><label for="s-${k}">${esc(label)}</label>
          ${type === 'textarea' ? `<textarea class="textarea" id="s-${k}" name="${k}" maxlength="600" style="min-height:80px">${v}</textarea>` : `<input class="input" id="s-${k}" name="${k}" value="${v}" maxlength="500">`}</div>`;
      }).join('')}</div>
      <div class="btn-row"><button class="btn btn-primary" type="submit">Simpan tetapan</button></div>
    </form>`;
    $('#site-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', e.target);
      btn.disabled = true;
      try { await adminApi('updateSettings', { settings: formData(e.target) }); toast('Tetapan disimpan. Laman awam dikemas kini dalam ~2 minit.', 'ok'); }
      catch (err) { toast(err.message, 'err'); }
      finally { btn.disabled = false; }
    });
  } catch (err) { panel.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`; }
}

/* ---------------- Jadual rujukan (generik) ---------------- */
const statusOpt = (cur) => `<select class="select" name="STATUS"><option ${cur !== 'TIDAK AKTIF' ? 'selected' : ''}>AKTIF</option><option ${cur === 'TIDAK AKTIF' ? 'selected' : ''}>TIDAK AKTIF</option></select>`;

const REF = {
  classes: {
    action: 'manageClasses', id: 'ID_KELAS', title: 'Kelas', note: 'Kelas digunakan untuk data murid. Kelas yang masih digunakan tidak boleh dipadam — tukar kepada TIDAK AKTIF.',
    cols: ['Tahun', 'Nama kelas', 'Status'],
    row: (r) => [`Tahun ${esc(r.TAHUN)}`, `<strong>${esc(r.NAMA_KELAS)}</strong>`, activeBadge(r.STATUS)],
    sort: (a, b) => Number(a.TAHUN) - Number(b.TAHUN) || a.NAMA_KELAS.localeCompare(b.NAMA_KELAS, undefined, { numeric: true }),
    form: (r = {}) => `<div class="grid-2"><div class="field"><label>Tahun</label><select class="select" name="TAHUN">${[1, 2, 3, 4, 5, 6].map((t) => `<option ${String(t) === r.TAHUN ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label>Nama kelas</label><input class="input" name="NAMA_KELAS" required maxlength="40" value="${esc(r.NAMA_KELAS || 'Cempaka ')}"></div></div>
      <div class="field"><label>Status</label>${statusOpt(r.STATUS)}</div>`
  },
  subjects: {
    action: 'manageSubjects', id: 'KOD_SUBJEK', title: 'Subjek', note: 'Subjek dipaparkan di laman awam dan borang muat naik. Ikon boleh guna emoji (cth. 🔬).',
    cols: ['Ikon', 'Kod', 'Nama subjek', 'Status'],
    row: (r) => [`<span style="font-size:1.3rem">${esc(r.IKON)}</span>`, `<code>${esc(r.KOD_SUBJEK)}</code>`, `<strong>${esc(r.NAMA_SUBJEK)}</strong>`, activeBadge(r.STATUS)],
    form: (r) => `<div class="grid-2"><div class="field"><label>Kod subjek</label><input class="input" name="KOD_SUBJEK" required maxlength="10" value="${esc(r?.KOD_SUBJEK || '')}" ${r ? 'readonly' : ''} placeholder="Cth: MAT" style="text-transform:uppercase"><span class="hint">2–10 huruf/nombor. Tidak boleh diubah selepas dicipta.</span></div>
      <div class="field"><label>Ikon (emoji)</label><input class="input" name="IKON" maxlength="8" value="${esc(r?.IKON || '')}"></div></div>
      <div class="field"><label>Nama subjek</label><input class="input" name="NAMA_SUBJEK" required maxlength="60" value="${esc(r?.NAMA_SUBJEK || '')}"></div>
      <div class="field"><label>Status</label>${statusOpt(r?.STATUS)}</div>`
  },
  categories: {
    action: 'manageCategories', id: 'ID_KATEGORI', title: 'Kategori', note: 'Kategori menentukan subfolder Drive (Projek→PROJECTS, Folio→FOLIO, Lukisan→DRAWINGS, Digital→DIGITAL_ART, STEM/Inovasi/Model→STEM, lain-lain→OTHERS).',
    cols: ['ID', 'Nama kategori', 'Status'],
    row: (r) => [`<code>${esc(r.ID_KATEGORI)}</code>`, `<strong>${esc(r.NAMA_KATEGORI)}</strong>`, activeBadge(r.STATUS)],
    form: (r = {}) => `<div class="field"><label>Nama kategori</label><input class="input" name="NAMA_KATEGORI" required maxlength="60" value="${esc(r.NAMA_KATEGORI || '')}"></div>
      <div class="field"><label>Status</label>${statusOpt(r.STATUS)}</div>`
  }
};

const ADMIN_CFG = {
  action: 'manageAdmins', id: 'EMAIL', title: 'Pentadbir',
  note: 'Hanya emel dalam senarai ini (status AKTIF) boleh log masuk. SUPER_ADMIN: semua akses · ADMIN: terbit, padam, urus murid & rujukan · EDITOR: tambah/sunting draf sahaja.',
  cols: ['Emel', 'Nama', 'Peranan', 'Status'],
  row: (r) => [`<strong>${esc(r.EMAIL)}</strong>${r.EMAIL.toLowerCase() === user.email ? ' <span class="badge badge-featured">Anda</span>' : ''}`, esc(r.NAMA_ADMIN), `<span class="badge badge-role">${esc(r.ROLE)}</span>`, activeBadge(r.STATUS)],
  form: (r) => `<div class="field"><label>Emel Google</label><input class="input" type="email" name="EMAIL" required value="${esc(r?.EMAIL || '')}" ${r ? 'readonly' : ''} placeholder="nama@gmail.com / nama@moe-dl.edu.my"></div>
    <div class="field"><label>Nama</label><input class="input" name="NAMA_ADMIN" required maxlength="80" value="${esc(r?.NAMA_ADMIN || '')}"></div>
    <div class="grid-2"><div class="field"><label>Peranan</label><select class="select" name="ROLE">${['EDITOR', 'ADMIN', 'SUPER_ADMIN'].map((x) => `<option ${x === (r?.ROLE || 'EDITOR') ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <div class="field"><label>Status</label>${statusOpt(r?.STATUS)}</div></div>`
};

async function refTab(cfg) {
  const colsN = cfg.cols.length + 1;
  panel.innerHTML = `<section class="card">
    <div class="card-head"><h2>${esc(cfg.title)}</h2><button class="btn btn-gold" id="ref-add">+ Tambah ${esc(cfg.title.toLowerCase())}</button></div>
    <p class="cell-sub" style="margin-top:-.4rem">${esc(cfg.note)}</p>
    <div class="table-wrap"><table><thead><tr>${cfg.cols.map((c) => `<th>${c}</th>`).join('')}<th style="text-align:right">Tindakan</th></tr></thead><tbody id="ref-rows">${loadingRows(colsN)}</tbody></table></div>
  </section>`;
  let items = [];
  const load = async () => {
    try {
      const d = await adminApi(cfg.action, { op: 'list' });
      items = cfg.sort ? d.items.sort(cfg.sort) : d.items;
      $('#ref-rows').innerHTML = items.length ? items.map((r) => `<tr>${cfg.row(r).map((c) => `<td>${c}</td>`).join('')}
        <td><div class="btn-row" style="justify-content:flex-end"><button class="btn btn-outline btn-sm" data-edit="${esc(r[cfg.id])}">Sunting</button>
        <button class="btn btn-ghost btn-sm" style="color:var(--red)" data-del="${esc(r[cfg.id])}">Padam</button></div></td></tr>`).join('') : emptyRow(colsN, 'Tiada rekod.');
    } catch (err) { $('#ref-rows').innerHTML = emptyRow(colsN, err.message); }
  };
  const edit = async (r) => {
    const res = await openModal({
      title: `${r ? 'Sunting' : 'Tambah'} ${cfg.title.toLowerCase()}`,
      body: cfg.form(r),
      onSubmit: (form) => adminApi(cfg.action, r ? { op: 'update', id: r[cfg.id], data: formData(form) } : { op: 'create', data: formData(form) })
    });
    if (res) { toast(`${cfg.title} disimpan${res.cascaded ? ` (${res.cascaded} rekod berkaitan dikemas kini)` : ''}.`, 'ok'); load(); }
  };
  $('#ref-add').addEventListener('click', () => edit(null));
  $('#ref-rows').addEventListener('click', async (e) => {
    const eb = e.target.closest('[data-edit]'), db = e.target.closest('[data-del]');
    if (eb) return edit(items.find((x) => x[cfg.id] === eb.dataset.edit));
    if (db) {
      if (!await confirmDialog(`Padam <strong>${esc(db.dataset.del)}</strong>?`, { confirmText: 'Padam', danger: true })) return;
      try { await adminApi(cfg.action, { op: 'delete', id: db.dataset.del }); toast('Dipadam.', 'ok'); load(); }
      catch (err) { toast(err.message, 'err'); }
    }
  });
  load();
}
