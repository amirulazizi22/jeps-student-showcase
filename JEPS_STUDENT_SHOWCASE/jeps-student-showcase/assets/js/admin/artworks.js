/** admin/artworks.js — Urus karya: tapis, terbit, nyahterbit, arkib, pilihan, padam */
import { $, esc, requireAuth, mountShell, adminApi, toast, hasRole, statusBadge, ynBadge, fmtDateTime, pagerHTML, loadingRows, emptyRow, confirmDialog, openModal, debounce, formData } from './core.js';

const user = requireAuth();
const isAdmin = hasRole(user, 'ADMIN');
let page = 1;
let collections = [];
const COLS = 6;

if (user) {
  mountShell('artworks', 'Urus Karya');
  init();
}

async function init() {
  const q = new URLSearchParams(location.search);
  const f = $('#filters');
  if (q.get('status')) f.elements.status.value = q.get('status');
  if (q.get('saved')) toast(`Karya ${q.get('saved')} berjaya disimpan.`, 'ok');
  try {
    const o = await adminApi('getFormOptions');
    collections = o.collections;
    f.elements.subjek.insertAdjacentHTML('beforeend', o.subjects.map((s) => `<option value="${esc(s.code)}">${esc(s.name)}</option>`).join(''));
  } catch (err) { toast(err.message, 'err'); }
  load();
}

async function load() {
  const p = formData($('#filters'));
  p.featured = p.featured ? '1' : '';
  $('#rows').innerHTML = loadingRows(COLS);
  try {
    const d = await adminApi('getAdminArtworks', { ...p, page, limit: 20 });
    $('#rows').innerHTML = d.items.length ? d.items.map(rowHTML).join('') : emptyRow(COLS, 'Tiada karya sepadan dengan penapis.');
    $('#pager').innerHTML = pagerHTML(d, 'karya');
  } catch (err) {
    $('#rows').innerHTML = emptyRow(COLS, err.message);
    $('#pager').innerHTML = '';
  }
}

function rowHTML(r) {
  const thumb = r.thumb
    ? `<img class="thumb-sm" src="${esc(r.thumb)}" alt="" loading="lazy">`
    : `<div class="thumb-sm" title="Imej peribadi (belum diterbitkan)">🔒<br>${r.imageCount} img</div>`;
  const actions = [`<a class="btn btn-outline btn-sm" href="upload.html?id=${encodeURIComponent(r.id)}">Sunting</a>`];
  if (r.status === 'PUBLISHED') actions.push(`<a class="btn btn-ghost btn-sm" href="../artwork.html?id=${encodeURIComponent(r.id)}" target="_blank" rel="noopener">Lihat</a>`);
  if (isAdmin) {
    if (r.status !== 'PUBLISHED') actions.push(`<button class="btn btn-primary btn-sm" data-act="publish" data-id="${esc(r.id)}">Terbit</button>`);
    if (r.status === 'PUBLISHED') actions.push(`<button class="btn btn-outline btn-sm" data-act="unpublish" data-id="${esc(r.id)}">Nyahterbit</button>`);
    if (r.status === 'PUBLISHED') actions.push(`<button class="btn btn-outline btn-sm" data-act="feature" data-id="${esc(r.id)}" data-cur="${esc(r.featured)}">★ Pilihan</button>`);
    if (r.status !== 'ARCHIVED') actions.push(`<button class="btn btn-ghost btn-sm" data-act="archive" data-id="${esc(r.id)}">Arkib</button>`);
    actions.push(`<button class="btn btn-ghost btn-sm" style="color:var(--red)" data-act="delete" data-id="${esc(r.id)}" data-title="${esc(r.title)}">Padam</button>`);
  }
  return `<tr>
    <td>${thumb}</td>
    <td><div class="cell-title">${esc(r.title)}</div><div class="cell-sub">${esc(r.id)} · ${esc(fmtDateTime(r.uploaded))}</div>${r.featured ? `<span class="badge badge-featured">★ ${esc(r.featured)}</span>` : ''}</td>
    <td>${esc(r.student)}<div class="cell-sub">Tahun ${esc(r.tahun)} · ${esc(r.kelas)}</div></td>
    <td>${esc(r.subject)}<div class="cell-sub">${esc(r.category)}</div></td>
    <td>${statusBadge(r.status)}<div class="cell-sub" style="margin-top:.3rem">Persetujuan: ${ynBadge(r.consent)}</div></td>
    <td class="actions-cell"><div class="btn-row">${actions.join('')}</div></td>
  </tr>`;
}

$('#rows').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const id = b.dataset.id, act = b.dataset.act;
  try {
    if (act === 'publish') {
      if (!await confirmDialog('Terbitkan karya ini kepada umum? Imej akan dikongsi melalui pautan awam.', { confirmText: 'Terbitkan' })) return;
      await adminApi('publishArtwork', { id }); toast('Karya diterbitkan.', 'ok');
    } else if (act === 'unpublish') {
      if (!await confirmDialog('Nyahterbit karya ini? Ia akan dikembalikan ke Draf dan imej dijadikan peribadi.', { confirmText: 'Nyahterbit' })) return;
      await adminApi('unpublishArtwork', { id }); toast('Karya dinyahterbit.', 'ok');
    } else if (act === 'archive') {
      if (!await confirmDialog('Arkibkan karya ini? Ia tidak akan dipaparkan kepada umum.', { confirmText: 'Arkibkan' })) return;
      await adminApi('archiveArtwork', { id }); toast('Karya diarkib.', 'ok');
    } else if (act === 'delete') {
      if (!await confirmDialog(`Padam <strong>${esc(b.dataset.title)}</strong> secara kekal? Rekod dibuang dari Google Sheets dan imej dipindah ke Trash Google Drive.`, { confirmText: 'Padam', danger: true })) return;
      await adminApi('deleteArtwork', { id }); toast('Karya dipadam.', 'ok');
    } else if (act === 'feature') {
      const cur = b.dataset.cur || 'TIDAK';
      const ok = await openModal({
        title: 'Tetapkan karya pilihan',
        body: `<div class="field"><label for="m-feat">Koleksi</label><select class="select" id="m-feat" name="label">
          <option value="TIDAK">Bukan karya pilihan</option>${collections.map((c) => `<option value="${esc(c)}" ${c === cur ? 'selected' : ''}>★ ${esc(c)}</option>`).join('')}</select>
          <span class="hint">Senarai koleksi boleh diubah di Tetapan &amp; Rujukan.</span></div>`,
        onSubmit: async (form) => adminApi('setFeatured', { id, label: form.elements.label.value })
      });
      if (!ok) return;
      toast('Status pilihan dikemas kini.', 'ok');
    }
    load();
  } catch (err) { toast(err.message, 'err'); }
});

$('#pager').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b && !b.disabled) { page = Number(b.dataset.page); load(); } });
const reload = () => { page = 1; load(); };
$('#filters').addEventListener('input', debounce((e) => { if (e.target.type === 'search') reload(); }, 400));
$('#filters').addEventListener('change', (e) => { if (e.target.type !== 'search') reload(); });
$('#filters').addEventListener('submit', (e) => { e.preventDefault(); reload(); });
