/**
 * admin/core.js — Teras panel admin: sesi, panggilan API, shell (sidebar/topbar), modal, toast
 * Token sesi disimpan dalam sessionStorage (hilang bila tab ditutup).
 * Peranan dalam sesi hanya untuk paparan UI — pelayan menyemak semula setiap tindakan.
 */
const TOKEN_KEY = 'jeps_admin_token';
const USER_KEY = 'jeps_admin_user';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export function getUser() { try { return JSON.parse(sessionStorage.getItem(USER_KEY)); } catch { return null; } }
export function setSession(token, user) { sessionStorage.setItem(TOKEN_KEY, token); sessionStorage.setItem(USER_KEY, JSON.stringify(user)); }
export function clearSession() { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(USER_KEY); }

const LEVEL = { EDITOR: 1, ADMIN: 2, SUPER_ADMIN: 3 };
export const hasRole = (user, role) => (LEVEL[user?.role] || 0) >= LEVEL[role];

export async function adminApi(action, params = {}) {
  let res;
  try {
    res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken() || ''}` },
      body: JSON.stringify({ action, params })
    });
  } catch {
    throw new Error('Tidak dapat menghubungi pelayan. Semak sambungan internet.');
  }
  let json;
  try { json = await res.json(); } catch { throw new Error(`Respons pelayan tidak sah (HTTP ${res.status}).`); }
  if (res.status === 401) {
    clearSession();
    location.replace('index.html?expired=1');
    throw new Error(json.message || 'Sesi tamat.');
  }
  if (!json.success) throw new Error(json.message || 'Ralat tidak diketahui.');
  return json.data;
}

export function requireAuth(minRole = 'EDITOR') {
  const user = getUser();
  if (!getToken() || !user) { location.replace('index.html'); return null; }
  if (!hasRole(user, minRole)) { location.replace('dashboard.html?denied=1'); return null; }
  return user;
}

const I = {
  dash: '<path d="M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z"/>',
  art: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  up: '<path d="M12 16V4M6 10l6-6 6 6M4 20h16"/>',
  stu: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  set: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  log: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>'
};
const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;

/** Bina sidebar + topbar. Pautan ditapis ikut peranan. */
export function mountShell(active, title) {
  const user = getUser();
  const links = [
    ['dashboard.html', 'Dashboard', I.dash, 'EDITOR', 'dashboard'],
    ['artworks.html', 'Urus Karya', I.art, 'EDITOR', 'artworks'],
    ['upload.html', 'Tambah Karya', I.up, 'EDITOR', 'upload'],
    ['students.html', 'Urus Murid', I.stu, 'EDITOR', 'students'],
    ['settings.html', 'Tetapan & Rujukan', I.set, 'ADMIN', 'settings'],
    ['logs.html', 'Log Aktiviti', I.log, 'ADMIN', 'logs']
  ].filter((l) => hasRole(user, l[3]));

  const shell = document.createElement('div');
  shell.className = 'admin';
  shell.innerHTML = `
    <aside class="sidebar" id="sidebar" aria-label="Menu admin">
      <a class="sb-brand" href="dashboard.html"><img class="sb-logo" src="../assets/images/logo-sk-jalan-empat.png" alt="Logo SK Jalan Empat" width="48" height="40"><span><strong>JEPS Admin</strong><small>Student Showcase</small></span></a>
      <div class="sb-label">Menu</div>
      <nav class="sb-nav">${links.map(([h, l, i, , k]) => `<a href="${h}"${k === active ? ' aria-current="page"' : ''}>${svg(i)}${l}</a>`).join('')}</nav>
      <div class="sb-label">Pautan</div>
      <nav class="sb-nav"><a href="../index.html" target="_blank" rel="noopener">${svg(I.ext)}Lihat laman awam</a>
        <a href="#" id="logout-btn">${svg(I.out)}Log keluar</a></nav>
      <div class="sb-foot"><strong style="color:#fff;letter-spacing:.04em;font-size:.78rem">SEKOLAH KEBANGSAAN JALAN EMPAT</strong><br><span style="color:var(--gold);font-style:italic">Cikgu AMIRUL AZIZI AMER</span></div>
    </aside>
    <div class="main">
      <header class="topbar">
        <div style="display:flex;align-items:center;gap:.6rem">
          <button class="menu-btn" id="menu-btn" aria-label="Buka menu" aria-expanded="false">${svg('<path d="M3 12h18M3 6h18M3 18h18"/>')}</button>
          <h1>${esc(title)}</h1>
        </div>
        <div class="user-chip">
          <div class="who"><strong>${esc(user?.name || user?.email)}</strong><small>${esc(user?.role)} · ${esc(user?.email)}</small></div>
          <div class="av">${user?.picture ? `<img src="${esc(user.picture)}" alt="" referrerpolicy="no-referrer">` : esc((user?.name || '?')[0])}</div>
        </div>
      </header>
      <main class="content" id="content"></main>
    </div>`;
  const page = $('#page');
  document.body.prepend(shell);
  $('#content').appendChild(page);
  page.hidden = false;

  const sb = $('#sidebar'), mb = $('#menu-btn');
  mb.addEventListener('click', () => {
    const open = !sb.classList.contains('is-open');
    sb.classList.toggle('is-open', open);
    mb.setAttribute('aria-expanded', String(open));
    let bd = $('.sb-backdrop');
    if (open && !bd) { bd = document.createElement('div'); bd.className = 'sb-backdrop'; bd.addEventListener('click', () => mb.click()); document.body.appendChild(bd); }
    if (!open && bd) bd.remove();
  });
  $('#logout-btn').addEventListener('click', (e) => {
    e.preventDefault();
    clearSession();
    try { window.google?.accounts?.id?.disableAutoSelect(); } catch { /* abaikan */ }
    location.replace('index.html?logout=1');
  });
  if (new URLSearchParams(location.search).get('denied')) toast('Anda tidak mempunyai kebenaran untuk halaman tersebut.', 'err');
}

/* ---------------- Toast ---------------- */
export function toast(msg, type = '') {
  let box = $('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.setAttribute('role', type === 'err' ? 'alert' : 'status');
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), type === 'err' ? 7000 : 3800);
}

/* ---------------- Modal ---------------- */
export function openModal({ title, body, submitText = 'Simpan', danger = false, onSubmit, wide = false }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'modal';
    if (wide) dlg.style.width = 'min(760px, calc(100% - 2rem))';
    dlg.innerHTML = `<form method="dialog" novalidate>
      <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="x-btn" data-close aria-label="Tutup">×</button></div>
      <div class="modal-body">${body}<div class="alert alert-error" data-err hidden></div></div>
      <div class="modal-foot"><button type="button" class="btn btn-outline" data-close>Batal</button>
        <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(submitText)}</button></div>
    </form>`;
    document.body.appendChild(dlg);
    const form = $('form', dlg), err = $('[data-err]', dlg), submit = $('[type=submit]', dlg);
    const close = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => close(null)));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.hidden = true;
      if (!onSubmit) return close(true);
      submit.disabled = true;
      const label = submit.textContent;
      submit.textContent = 'Memproses…';
      try {
        const result = await onSubmit(form, dlg);
        close(result === undefined ? true : result);
      } catch (ex) {
        err.textContent = ex.message; err.hidden = false;
        submit.disabled = false; submit.textContent = label;
      }
    });
    dlg.showModal();
    const first = $('input:not([type=hidden]):not([readonly]), select, textarea', dlg);
    first && first.focus();
  });
}

export function confirmDialog(message, { title = 'Sahkan tindakan', confirmText = 'Ya, teruskan', danger = false } = {}) {
  return openModal({ title, body: `<p style="margin:0">${message}</p>`, submitText: confirmText, danger }).then(Boolean);
}

/* ---------------- Format ---------------- */
export function fmtDateTime(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/.exec(s || '');
  if (!m) return s || '—';
  const b = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'][Number(m[2]) - 1];
  return `${Number(m[3])} ${b} ${m[1]}${m[4] ? `, ${m[4]}:${m[5]}` : ''}`;
}

const STATUS_LABEL = { PUBLISHED: 'Diterbitkan', DRAFT: 'Draf', ARCHIVED: 'Arkib' };
export const statusBadge = (s) => `<span class="badge badge-${esc(String(s).toLowerCase())}">${esc(STATUS_LABEL[s] || s)}</span>`;
export const ynBadge = (v) => `<span class="badge badge-${v === 'YA' ? 'ya' : 'tidak'}">${v === 'YA' ? 'Ya' : 'Tidak'}</span>`;
export const activeBadge = (v) => `<span class="badge badge-${v === 'AKTIF' ? 'aktif' : 'tidak-aktif'}">${esc(v || '—')}</span>`;

export function pagerHTML(d, label = 'rekod') {
  return `<span>${d.total} ${label} · halaman ${d.page}/${d.pages}</span>
    <div class="btn-row"><button class="btn btn-outline btn-sm" data-page="${d.page - 1}" ${d.page <= 1 ? 'disabled' : ''}>← Sebelum</button>
    <button class="btn btn-outline btn-sm" data-page="${d.page + 1}" ${d.page >= d.pages ? 'disabled' : ''}>Seterusnya →</button></div>`;
}

export const loadingRows = (cols, n = 5) => Array.from({ length: n }, () => `<tr>${Array.from({ length: cols }, () => '<td><div class="skel"></div></td>').join('')}</tr>`).join('');
export const emptyRow = (cols, text) => `<tr class="empty-row"><td colspan="${cols}">${esc(text)}</td></tr>`;

/** Ambil nilai borang sebagai objek (nama elemen = kunci) */
export function formData(form) {
  const o = {};
  $$('[name]', form).forEach((el) => {
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value.trim();
  });
  return o;
}
