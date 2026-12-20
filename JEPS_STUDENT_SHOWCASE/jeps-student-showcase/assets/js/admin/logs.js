/** admin/logs.js — Log aktiviti */
import { $, esc, requireAuth, mountShell, adminApi, fmtDateTime, pagerHTML, loadingRows, emptyRow, debounce, formData } from './core.js';

const user = requireAuth('ADMIN');
let page = 1, actionsFilled = false;

if (user) {
  mountShell('logs', 'Log Aktiviti');
  load();
}

async function load() {
  $('#rows').innerHTML = loadingRows(5, 8);
  try {
    const d = await adminApi('getActivityLogs', { ...formData($('#filters')), page, limit: 50 });
    if (!actionsFilled) {
      $('#filters').elements.action.insertAdjacentHTML('beforeend', d.actions.map((a) => `<option>${esc(a)}</option>`).join(''));
      actionsFilled = true;
    }
    $('#rows').innerHTML = d.items.length ? d.items.map((l) => `<tr>
      <td class="cell-sub" style="white-space:nowrap">${esc(fmtDateTime(l.timestamp))}</td>
      <td>${esc(l.email)}</td>
      <td><span class="badge badge-role">${esc(l.action)}</span></td>
      <td><code style="font-size:.78rem">${esc(l.recordId)}</code></td>
      <td>${esc(l.description)}</td></tr>`).join('') : emptyRow(5, 'Tiada log sepadan.');
    $('#pager').innerHTML = pagerHTML(d, 'log');
  } catch (err) { $('#rows').innerHTML = emptyRow(5, err.message); }
}

$('#pager').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b && !b.disabled) { page = Number(b.dataset.page); load(); } });
const reload = () => { page = 1; load(); };
$('#filters').addEventListener('input', debounce((e) => { if (e.target.type === 'search') reload(); }, 400));
$('#filters').addEventListener('change', (e) => { if (e.target.type !== 'search') reload(); });
$('#filters').addEventListener('submit', (e) => { e.preventDefault(); reload(); });
