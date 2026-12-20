/** admin/dashboard.js — Ringkasan statistik & aktiviti */
import { $, esc, requireAuth, mountShell, adminApi, statusBadge, fmtDateTime, loadingRows, emptyRow, toast } from './core.js';

const user = requireAuth();
if (user) {
  mountShell('dashboard', 'Dashboard');
  load();
}

async function load() {
  $('#recent').innerHTML = loadingRows(3);
  $('#welcome').textContent = `Selamat datang, ${user.name || user.email}. Peranan anda: ${user.role}.`;
  try {
    const d = await adminApi('getAdminDashboard');
    const s = d.stats;
    const cards = [
      ['Jumlah karya', s.total, 'var(--navy)'], ['Diterbitkan', s.published, '#1F7A4D'], ['Draf', s.draft, '#C58B00'],
      ['Arkib', s.archived, '#888'], ['Murid diwakili', s.students, 'var(--gold)'], ['Kelas', s.classes, 'var(--gold)'], ['Subjek aktif', s.subjects, 'var(--gold)']
    ];
    $('#stats').innerHTML = cards.map(([l, v, c]) => `<div class="stat-card" style="--accent:${c}"><div class="v">${Number(v).toLocaleString('ms-MY')}</div><div class="l">${l}</div></div>`).join('');

    $('#recent').innerHTML = d.recent.length ? d.recent.map((r) => `<tr>
      <td><a class="cell-title" href="upload.html?id=${encodeURIComponent(r.id)}">${esc(r.title)}</a><div class="cell-sub">${esc(r.student)} · ${esc(r.tahun)} ${esc(r.kelas)}</div></td>
      <td>${statusBadge(r.status)}</td><td class="cell-sub">${esc(fmtDateTime(r.updated))}</td></tr>`).join('')
      : emptyRow(3, 'Belum ada karya. Mula dengan "Tambah karya baharu".');

    if (s.noConsent) {
      $('#consent-alert').innerHTML = `<div class="alert alert-warn"><strong>${s.noConsent}</strong> daripada ${s.totalStudents} murid belum mempunyai persetujuan paparan awam. Karya mereka tidak boleh diterbitkan. <a href="students.html?consent=TIDAK">Semak senarai</a></div>`;
    }
    if (d.logs.length) {
      $('#logs-box').hidden = false;
      $('#logs').innerHTML = d.logs.map((l) => `<tr><td><span class="badge badge-role">${esc(l.action)}</span><div class="cell-sub">${esc(l.description)}</div></td><td class="cell-sub" style="white-space:nowrap">${esc(fmtDateTime(l.timestamp))}<br>${esc(l.email)}</td></tr>`).join('');
    }
  } catch (err) {
    toast(err.message, 'err');
    $('#recent').innerHTML = emptyRow(3, err.message);
  }
}
