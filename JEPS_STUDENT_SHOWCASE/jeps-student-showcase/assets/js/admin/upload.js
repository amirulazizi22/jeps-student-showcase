/**
 * admin/upload.js — Borang tambah/sunting karya
 * Aliran: pilih murid → isi maklumat → pilih imej (pratonton, buang, susun) → validasi
 *       → mampatkan & muat naik setiap imej ke Drive (uploadImage) → simpan metadata (create/updateArtwork)
 */
import { $, $$, esc, requireAuth, mountShell, adminApi, toast, hasRole, formData } from './core.js';

const user = requireAuth();
const editId = new URLSearchParams(location.search).get('id');
let opts = null;
let images = []; // { kind:'new', file, url, size } | { kind:'old', f, t, url }
let existing = null;
let dirty = false;

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_IMAGES = 5;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

if (user) {
  mountShell('upload', editId ? 'Sunting Karya' : 'Tambah Karya');
  init();
}

async function init() {
  try {
    opts = await adminApi('getFormOptions');
    fillOptions();
    if (editId) {
      existing = await adminApi('getAdminArtwork', { id: editId });
      fillExisting(existing);
    } else {
      $('#f-date').value = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
    }
    applyRoleRules();
    $('#form-loading').hidden = true;
    $('#art-form').hidden = false;
  } catch (err) {
    $('#form-loading').innerHTML = `<div class="alert alert-error">${esc(err.message)}</div><a class="btn btn-outline" href="artworks.html">← Kembali</a>`;
  }
}

/* ---------------- Pilihan borang ---------------- */
function fillOptions() {
  renderStudents('');
  $('#f-subj').innerHTML = '<option value="">— Pilih subjek —</option>' + opts.subjects.map((s) => `<option value="${esc(s.code)}">${esc(s.name)}</option>`).join('');
  $('#f-cat').innerHTML = '<option value="">— Pilih kategori —</option>' + opts.categories.map((c) => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
  $('#f-feat').innerHTML = '<option value="TIDAK">Tidak</option>' + opts.collections.map((c) => `<option value="${esc(c)}">★ ${esc(c)}</option>`).join('');
  $('#f-date').max = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
}

function renderStudents(q) {
  const sel = $('#stu-select');
  const keep = sel.value;
  const needle = q.toLowerCase();
  const list = opts.students.filter((s) => !needle || `${s.name} ${s.tahun} ${s.kelas} ${s.id}`.toLowerCase().includes(needle));
  const groups = {};
  list.forEach((s) => { (groups[`Tahun ${s.tahun} · ${s.kelas}`] ||= []).push(s); });
  sel.innerHTML = Object.keys(groups).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((g) =>
    `<optgroup label="${esc(g)}">${groups[g].map((s) => `<option value="${esc(s.id)}">${esc(s.name)}${s.consent === 'YA' ? '' : ' (tiada persetujuan)'}</option>`).join('')}</optgroup>`).join('')
    || '<option disabled>Tiada murid sepadan</option>';
  if (keep && list.some((s) => s.id === keep)) sel.value = keep;
}

function showStudent(id) {
  const s = opts.students.find((x) => x.id === id);
  $('#i-id').value = s ? s.id : '';
  $('#i-tahun').value = s ? s.tahun : '';
  $('#i-kelas').value = s ? s.kelas : '';
  $('#consent-info').innerHTML = !s ? '' : s.consent === 'YA'
    ? '<div class="alert alert-ok">✓ Murid ini mempunyai persetujuan paparan awam (PUBLIC_CONSENT = YA).</div>'
    : '<div class="alert alert-warn">⚠ Murid ini <strong>belum</strong> mempunyai persetujuan paparan awam. Karya hanya boleh disimpan sebagai Draf sehingga persetujuan dikemas kini di Urus Murid.</div>';
}

$('#stu-filter').addEventListener('input', (e) => renderStudents(e.target.value));
$('#stu-select').addEventListener('change', (e) => { showStudent(e.target.value); dirty = true; });

/* ---------------- Mod sunting ---------------- */
function fillExisting(k) {
  if (!opts.students.some((s) => s.id === k.ID_MURID)) {
    opts.students.push({ id: k.ID_MURID, name: k.NAMA_MURID, tahun: k.TAHUN, kelas: k.KELAS, consent: 'TIDAK' });
    renderStudents('');
  }
  $('#stu-select').value = k.ID_MURID;
  showStudent(k.ID_MURID);
  const f = $('#art-form');
  ['TAJUK_KARYA', 'DESKRIPSI', 'OBJEKTIF', 'KEMAHIRAN', 'TARIKH_KARYA'].forEach((n) => { f.elements[n].value = k[n] || ''; });
  ensureOption($('#f-subj'), k.KOD_SUBJEK, k.SUBJEK);
  ensureOption($('#f-cat'), k.KATEGORI, k.KATEGORI);
  f.elements.KOD_SUBJEK.value = k.KOD_SUBJEK;
  f.elements.KATEGORI.value = k.KATEGORI;
  $$('input[name=STATUS]').forEach((r) => { r.checked = r.value === k.STATUS; });
  ensureOption($('#f-feat'), k.FEATURED || 'TIDAK', k.FEATURED);
  $('#f-feat').value = k.FEATURED || 'TIDAK';
  $('#f-consent').checked = k.PERSETUJUAN === 'YA';
  images = k.images.map((i) => ({ kind: 'old', f: i.f, t: i.t, url: i.preview }));
  renderPreviews();
  $('#submit-btn').textContent = 'Simpan perubahan';
  updateCounter();
}

function ensureOption(sel, value, label) {
  if (value && ![...sel.options].some((o) => o.value === value)) sel.insertAdjacentHTML('beforeend', `<option value="${esc(value)}">${esc(label || value)} (tidak aktif)</option>`);
}

function applyRoleRules() {
  const isAdmin = hasRole(user, 'ADMIN');
  if (!isAdmin) {
    $$('input[name=STATUS]').forEach((r) => { if (r.value !== 'DRAFT') r.disabled = true; });
    $('#featured-field').hidden = true;
    $('#status-hint').textContent = 'Peranan EDITOR hanya boleh menyimpan Draf. Admin akan menyemak dan menerbitkan.';
    if (existing && existing.STATUS !== 'DRAFT') {
      $$('#art-form input, #art-form select, #art-form textarea, #art-form button').forEach((el) => { el.disabled = true; });
      $('#form-loading').hidden = true;
      $('#art-form').insertAdjacentHTML('afterbegin', '<div class="alert alert-warn">Karya ini sudah diterbitkan/diarkib. Hanya Admin boleh menyuntingnya.</div>');
    }
  }
}

/* ---------------- Imej ---------------- */
const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.round(b / 1024)}KB`);

function addFiles(fileList) {
  const err = [];
  for (const file of fileList) {
    if (images.length >= MAX_IMAGES) { err.push(`Maksimum ${MAX_IMAGES} imej.`); break; }
    if (!TYPES.includes(file.type)) { err.push(`${file.name}: format tidak disokong (guna JPG/PNG/WEBP).`); continue; }
    if (file.size > MAX_BYTES) { err.push(`${file.name}: melebihi 8MB (${fmtSize(file.size)}).`); continue; }
    if (images.some((i) => i.kind === 'new' && i.file.name === file.name && i.file.size === file.size)) continue;
    images.push({ kind: 'new', file, url: URL.createObjectURL(file), size: file.size });
  }
  $('#img-err').textContent = err.join(' ');
  dirty = true;
  renderPreviews();
}

function renderPreviews() {
  $('#previews').innerHTML = images.map((im, i) => `
    <div class="preview${i === 0 ? ' is-cover' : ''}">
      ${im.url ? `<img src="${esc(im.url)}" alt="Pratonton imej ${i + 1}">` : '<div style="display:grid;place-items:center;height:100%;font-size:.75rem;color:var(--muted)">Tiada pratonton</div>'}
      ${i === 0 ? '<span class="tag">UTAMA</span>' : ''}
      ${im.size ? `<span class="size">${fmtSize(im.size)}</span>` : ''}
      <div class="bar">
        ${i > 0 ? `<button type="button" data-cover="${i}" aria-label="Jadikan imej ${i + 1} imej utama">★ Utama</button>` : '<span></span>'}
        <button type="button" class="rm" data-rm="${i}" aria-label="Buang imej ${i + 1}">✕ Buang</button>
      </div>
    </div>`).join('');
  $('#dropzone').hidden = images.length >= MAX_IMAGES;
}

$('#previews').addEventListener('click', (e) => {
  const rm = e.target.closest('[data-rm]'), cv = e.target.closest('[data-cover]');
  if (rm) {
    const [removed] = images.splice(Number(rm.dataset.rm), 1);
    if (removed.kind === 'new') URL.revokeObjectURL(removed.url);
  } else if (cv) {
    const [m] = images.splice(Number(cv.dataset.cover), 1);
    images.unshift(m);
  } else return;
  dirty = true;
  renderPreviews();
});

const dz = $('#dropzone'), fi = $('#file-input');
dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } });
fi.addEventListener('change', () => { addFiles(fi.files); fi.value = ''; });
['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-over'); }));
['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-over'); }));
dz.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));

/** Mampatkan imej dalam pelayar (had Netlify Function ~6MB setiap permintaan) */
async function compress(file, maxDim, quality, maxBytes) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  let w, h, src;
  if (bmp) { w = bmp.width; h = bmp.height; src = bmp; }
  else {
    src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error(`${file.name}: imej tidak dapat dibaca.`)); im.src = URL.createObjectURL(file); });
    w = src.naturalWidth; h = src.naturalHeight;
  }
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const cw = Math.round(w * scale), ch = Math.round(h * scale);
  const canvas = document.createElement('canvas');
  canvas.width = cw; canvas.height = ch;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(src, 0, 0, cw, ch);
  let q = quality, blob;
  do {
    blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', q));
    q -= 0.08;
  } while (blob && blob.size > maxBytes && q > 0.4);
  if (!blob) throw new Error(`${file.name}: gagal memproses imej.`);
  const b64 = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  return { b64, size: blob.size };
}

/* ---------------- Validasi & simpan ---------------- */
const desc = $('#f-desc');
function updateCounter() { $('[data-count="f-desc"]').textContent = desc.value.length; }
desc.addEventListener('input', updateCounter);
$('#art-form').addEventListener('input', () => { dirty = true; });

function validate(d) {
  const errors = [];
  $$('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  const mark = (sel, msg) => { const el = $(sel); el && el.classList.add('is-invalid'); errors.push(msg); };
  if (!d.ID_MURID) mark('#stu-select', 'Pilih murid.');
  if (d.TAJUK_KARYA.length < 3) mark('#f-title', 'Tajuk karya sekurang-kurangnya 3 aksara.');
  if (!d.KOD_SUBJEK) mark('#f-subj', 'Pilih subjek.');
  if (!d.KATEGORI) mark('#f-cat', 'Pilih kategori.');
  if (!d.TARIKH_KARYA) mark('#f-date', 'Isi tarikh penghantaran.');
  else if (d.TARIKH_KARYA > $('#f-date').max) mark('#f-date', 'Tarikh penghantaran tidak boleh pada masa hadapan.');
  if (d.DESKRIPSI.length < 10) mark('#f-desc', 'Deskripsi sekurang-kurangnya 10 aksara.');
  if (!images.length) { errors.push('Muat naik sekurang-kurangnya satu imej.'); $('#img-err').textContent = 'Sekurang-kurangnya satu imej diperlukan.'; }
  if (d.STATUS === 'PUBLISHED') {
    const s = opts.students.find((x) => x.id === d.ID_MURID);
    if (!d.PERSETUJUAN) errors.push('Tandakan pengesahan persetujuan untuk menerbitkan.');
    if (s && s.consent !== 'YA') errors.push('Murid belum mempunyai PUBLIC_CONSENT = YA — simpan sebagai Draf.');
  }
  return errors;
}

$('#art-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const d = formData(e.target);
  d.ID_MURID = $('#stu-select').value;
  const errors = validate(d);
  if (errors.length) { toast(errors[0], 'err'); $('.is-invalid')?.focus(); return; }

  const btn = $('#submit-btn'), prog = $('#progress');
  btn.disabled = true;
  try {
    const finalImages = [];
    const newCount = images.filter((i) => i.kind === 'new').length;
    let n = 0;
    for (const im of images) {
      if (im.kind === 'old') { finalImages.push({ f: im.f, t: im.t }); continue; }
      n++;
      prog.textContent = `Mengoptimumkan & memuat naik imej ${n}/${newCount}…`;
      const full = await compress(im.file, 2000, 0.86, 3.2 * 1024 * 1024);
      const thumb = await compress(im.file, 640, 0.8, 400 * 1024);
      const up = await adminApi('uploadImage', { name: im.file.name, mime: 'image/jpeg', data: full.b64, thumbMime: 'image/jpeg', thumb: thumb.b64 });
      // Tukar kepada 'old' supaya tidak dimuat naik semula jika simpan gagal
      Object.assign(im, { kind: 'old', f: up.f, t: up.t });
      finalImages.push({ f: up.f, t: up.t });
    }
    prog.textContent = 'Menyimpan maklumat karya…';
    const data = {
      ID_MURID: d.ID_MURID, TAJUK_KARYA: d.TAJUK_KARYA, KOD_SUBJEK: d.KOD_SUBJEK, KATEGORI: d.KATEGORI,
      DESKRIPSI: d.DESKRIPSI, OBJEKTIF: d.OBJEKTIF, KEMAHIRAN: d.KEMAHIRAN, TARIKH_KARYA: d.TARIKH_KARYA,
      STATUS: d.STATUS, PERSETUJUAN: d.PERSETUJUAN ? 'YA' : 'TIDAK', images: finalImages
    };
    if (hasRole(user, 'ADMIN')) data.FEATURED = d.FEATURED;
    const res = editId ? await adminApi('updateArtwork', { id: editId, data }) : await adminApi('createArtwork', { data });
    dirty = false;
    prog.textContent = '';
    toast(editId ? 'Perubahan disimpan.' : `Karya disimpan (${res.status}).`, 'ok');
    setTimeout(() => location.assign(`artworks.html?saved=${encodeURIComponent(res.id)}`), 700);
  } catch (err) {
    prog.textContent = '';
    toast(err.message, 'err');
    btn.disabled = false;
  }
});

window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
