/** admin/students.js — Urus murid, persetujuan awam & import CSV */
import { $, esc, requireAuth, mountShell, adminApi, toast, hasRole, ynBadge, activeBadge, pagerHTML, loadingRows, emptyRow, confirmDialog, openModal, debounce, formData } from './core.js';

const user = requireAuth();
const isAdmin = hasRole(user, 'ADMIN');
let page = 1;
let classes = [];
let rowsCache = [];
const COLS = 7;

if (user) {
  mountShell('students', 'Urus Murid');
  init();
}

async function init() {
  const q = new URLSearchParams(location.search);
  if (q.get('consent')) $('#filters').elements.consent.value = q.get('consent');
  $('#admin-actions').hidden = !isAdmin;
  try {
    const o = await adminApi('getFormOptions');
    classes = o.classes;
    fillClassFilter();
  } catch (err) { toast(err.message, 'err'); }
  load();
}

function fillClassFilter() {
  const f = $('#filters'), t = f.elements.tahun.value, cur = f.elements.kelas.value;
  const names = [...new Set(classes.filter((c) => !t || c.tahun === t).map((c) => c.name))];
  f.elements.kelas.innerHTML = '<option value="">Semua kelas</option>' + names.map((n) => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('');
}

async function load() {
  $('#rows').innerHTML = loadingRows(COLS);
  try {
    const d = await adminApi('manageStudents', { op: 'list', ...formData($('#filters')), page, limit: 50 });
    rowsCache = d.items;
    $('#rows').innerHTML = d.items.length ? d.items.map(rowHTML).join('') : emptyRow(COLS, 'Tiada murid. Tambah murid atau import CSV.');
    $('#pager').innerHTML = pagerHTML(d, 'murid');
  } catch (err) {
    $('#rows').innerHTML = emptyRow(COLS, err.message);
  }
}

function rowHTML(m) {
  const consentYes = m.PUBLIC_CONSENT === 'YA';
  const actions = isAdmin ? `
    <button class="btn btn-outline btn-sm" data-act="edit" data-id="${esc(m.ID_MURID)}">Sunting</button>
    <button class="btn ${consentYes ? 'btn-ghost' : 'btn-primary'} btn-sm" data-act="consent" data-id="${esc(m.ID_MURID)}" data-v="${consentYes ? 'TIDAK' : 'YA'}">${consentYes ? 'Tarik persetujuan' : 'Beri persetujuan'}</button>
    <button class="btn btn-ghost btn-sm" style="color:var(--red)" data-act="delete" data-id="${esc(m.ID_MURID)}">Padam</button>` : '<span class="cell-sub">Lihat sahaja</span>';
  return `<tr>
    <td><div class="cell-title">${esc(m.NAMA_PENUH)}</div><div class="cell-sub">${esc(m.ID_MURID)}</div></td>
    <td>Tahun ${esc(m.TAHUN)}<div class="cell-sub">${esc(m.KELAS)}</div></td>
    <td>${activeBadge(m.STATUS)}</td>
    <td><span class="badge badge-role">${esc(m.STATUS_PAPARAN || 'PENUH')}</span></td>
    <td>${ynBadge(consentYes ? 'YA' : 'TIDAK')}</td>
    <td>${m.KARYA}</td>
    <td><div class="btn-row" style="justify-content:flex-end">${actions}</div></td>
  </tr>`;
}

function studentForm(m = {}) {
  const t = m.TAHUN || '1';
  const opt = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`).join('');
  return `
    <div class="field"><label for="m-name">Nama penuh <span class="req">*</span></label><input class="input" id="m-name" name="NAMA_PENUH" required maxlength="120" value="${esc(m.NAMA_PENUH)}"></div>
    <div class="grid-2">
      <div class="field"><label for="m-tahun">Tahun <span class="req">*</span></label><select class="select" id="m-tahun" name="TAHUN">${opt([1, 2, 3, 4, 5, 6].map((x) => [String(x), `Tahun ${x}`]), t)}</select></div>
      <div class="field"><label for="m-kelas">Kelas <span class="req">*</span></label><select class="select" id="m-kelas" name="KELAS"></select></div>
    </div>
    <div class="grid-2">
      <div class="field"><label for="m-status">Status</label><select class="select" id="m-status" name="STATUS">${opt([['AKTIF', 'Aktif'], ['TIDAK AKTIF', 'Tidak aktif']], m.STATUS || 'AKTIF')}</select></div>
      <div class="field"><label for="m-disp">Status paparan nama</label><select class="select" id="m-disp" name="STATUS_PAPARAN">${opt([['PENUH', 'Nama penuh'], ['SINGKATAN', 'Nama singkatan'], ['SEMBUNYI', 'Sembunyi nama']], m.STATUS_PAPARAN || 'PENUH')}</select></div>
    </div>
    <div class="field"><label for="m-consent">Persetujuan awam (PUBLIC_CONSENT)</label><select class="select" id="m-consent" name="PUBLIC_CONSENT">${opt([['TIDAK', 'TIDAK — belum ada persetujuan'], ['YA', 'YA — ibu bapa/penjaga bersetuju']], m.PUBLIC_CONSENT === 'YA' ? 'YA' : 'TIDAK')}</select>
      <span class="hint">Tukar YA → TIDAK akan menyahterbit semua karya murid ini.</span></div>`;
}

function bindClassSelect(dlg, current) {
  const tSel = $('#m-tahun', dlg), kSel = $('#m-kelas', dlg);
  const fill = () => {
    const list = classes.filter((c) => c.tahun === tSel.value);
    kSel.innerHTML = list.map((c) => `<option ${c.name === current ? 'selected' : ''}>${esc(c.name)}</option>`).join('') || '<option value="">Tiada kelas aktif</option>';
  };
  tSel.addEventListener('change', fill);
  fill();
}

async function editStudent(m) {
  const isNew = !m;
  const p = openModal({
    title: isNew ? 'Tambah murid' : 'Sunting murid',
    body: studentForm(m || {}),
    onSubmit: async (form) => {
      const data = formData(form);
      if (data.NAMA_PENUH.length < 3) throw new Error('Nama penuh sekurang-kurangnya 3 aksara.');
      if (!data.KELAS) throw new Error('Pilih kelas.');
      if (!isNew && m.PUBLIC_CONSENT === 'YA' && data.PUBLIC_CONSENT === 'TIDAK' && m.KARYA > 0) {
        if (!window.confirm('Menarik balik persetujuan akan menyahterbit semua karya murid ini. Teruskan?')) throw new Error('Dibatalkan.');
      }
      return isNew ? adminApi('manageStudents', { op: 'create', data }) : adminApi('manageStudents', { op: 'update', id: m.ID_MURID, data });
    }
  });
  bindClassSelect(document.querySelector('dialog.modal:last-of-type'), m?.KELAS);
  const res = await p;
  if (res) { toast(isNew ? 'Murid ditambah.' : `Murid dikemas kini${res.unpublished ? ` — ${res.unpublished} karya dinyahterbit` : ''}.`, 'ok'); load(); }
}

/* ---------- Import CSV ---------- */
function parseCSV(text) {
  const rows = [];
  text.replace(/\r/g, '').split('\n').forEach((line) => {
    if (!line.trim()) return;
    const cells = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if ((ch === ',' || ch === ';' || ch === '\t') && !q) { cells.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    cells.push(cur.trim());
    rows.push(cells);
  });
  if (rows.length && /nama/i.test(rows[0][0] || '')) rows.shift(); // buang baris tajuk
  return rows.map((c) => ({
    NAMA_PENUH: c[0] || '', TAHUN: (c[1] || '').replace(/\D/g, ''), KELAS: c[2] || '',
    PUBLIC_CONSENT: /^(ya|yes|y|1)$/i.test(c[3] || '') ? 'YA' : 'TIDAK',
    STATUS_PAPARAN: ['PENUH', 'SINGKATAN', 'SEMBUNYI'].includes((c[4] || '').toUpperCase()) ? c[4].toUpperCase() : 'PENUH'
  }));
}

$('#btn-import')?.addEventListener('click', async () => {
  const res = await openModal({
    title: 'Import murid dari CSV', wide: true, submitText: 'Import',
    body: `<p class="cell-sub" style="margin-top:0">Tampal data dari Excel/Google Sheets. Format lajur: <strong>NAMA, TAHUN, KELAS, PERSETUJUAN (YA/TIDAK), PAPARAN (PENUH/SINGKATAN/SEMBUNYI)</strong>. Maksimum 500 baris. Pendua (nama + kelas sama) dilangkau.</p>
      <div class="field"><label for="m-csv">Data CSV</label><textarea class="textarea" id="m-csv" name="csv" style="min-height:220px;font-family:monospace;font-size:.82rem" placeholder="NAMA,TAHUN,KELAS,PERSETUJUAN,PAPARAN&#10;AHMAD DANIAL BIN ROSLAN,4,Cempaka 2,YA,PENUH&#10;NUR AISYAH BINTI KAMAL,4,Cempaka 2,TIDAK,SINGKATAN"></textarea></div>
      <div class="field"><label for="m-file">…atau pilih fail .csv</label><input type="file" id="m-file" accept=".csv,text/csv"></div>
      <p class="cell-sub" id="m-preview"></p>`,
    onSubmit: async (form) => {
      const rows = parseCSV(form.elements.csv.value);
      if (!rows.length) throw new Error('Tiada data dikesan.');
      if (rows.length > 500) throw new Error('Maksimum 500 baris setiap import.');
      return adminApi('manageStudents', { op: 'bulkCreate', rows });
    }
  });
  if (res) {
    const errs = res.errors.length ? ` ${res.errors.length} ralat (baris ${res.errors.slice(0, 5).map((e) => e.row).join(', ')}${res.errors.length > 5 ? '…' : ''}): ${res.errors[0].message}` : '';
    toast(`${res.inserted} murid diimport, ${res.skipped} pendua dilangkau.${errs}`, res.errors.length ? 'err' : 'ok');
    load();
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'm-csv') $('#m-preview').textContent = `${parseCSV(e.target.value).length} baris dikesan.`;
});
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'm-file' || !e.target.files[0]) return;
  const text = await e.target.files[0].text();
  $('#m-csv').value = text;
  $('#m-preview').textContent = `${parseCSV(text).length} baris dikesan.`;
});

$('#btn-add')?.addEventListener('click', () => editStudent(null));

$('#rows').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const m = rowsCache.find((x) => x.ID_MURID === b.dataset.id);
  try {
    if (b.dataset.act === 'edit') return editStudent(m);
    if (b.dataset.act === 'consent') {
      const v = b.dataset.v;
      const msg = v === 'YA'
        ? `Sahkan ibu bapa/penjaga <strong>${esc(m.NAMA_PENUH)}</strong> telah memberi persetujuan untuk paparan awam?`
        : `Tarik balik persetujuan <strong>${esc(m.NAMA_PENUH)}</strong>? Semua karya yang diterbitkan (${m.KARYA} karya berkaitan) akan dinyahterbit dan imej dijadikan peribadi.`;
      if (!await confirmDialog(msg, { confirmText: v === 'YA' ? 'Sahkan persetujuan' : 'Tarik balik', danger: v === 'TIDAK' })) return;
      const r = await adminApi('manageStudents', { op: 'setConsent', id: m.ID_MURID, value: v });
      toast(v === 'YA' ? 'Persetujuan direkodkan.' : `Persetujuan ditarik balik. ${r.unpublished} karya dinyahterbit.`, 'ok');
    }
    if (b.dataset.act === 'delete') {
      if (!await confirmDialog(`Padam rekod <strong>${esc(m.NAMA_PENUH)}</strong>? Hanya murid tanpa karya boleh dipadam.`, { confirmText: 'Padam', danger: true })) return;
      await adminApi('manageStudents', { op: 'delete', id: m.ID_MURID });
      toast('Murid dipadam.', 'ok');
    }
    load();
  } catch (err) { toast(err.message, 'err'); }
});

$('#pager').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b && !b.disabled) { page = Number(b.dataset.page); load(); } });
const reload = () => { page = 1; load(); };
$('#filters').addEventListener('input', debounce((e) => { if (e.target.type === 'search') reload(); }, 400));
$('#filters').addEventListener('change', (e) => { if (e.target.name === 'tahun') fillClassFilter(); if (e.target.type !== 'search') reload(); });
$('#filters').addEventListener('submit', (e) => { e.preventDefault(); reload(); });
