/** admin/login.js — Log masuk dengan kod 6 digit yang dihantar ke emel admin */
import { $, esc, getToken, getUser, setSession } from './core.js';

const msg = $('#login-msg');
const status = $('#login-status');
const emailForm = $('#email-form');
const codeForm = $('#code-form');
const q = new URLSearchParams(location.search);
let email = '';
let timer = null;

const show = (text, type = 'error') => { msg.innerHTML = text ? `<div class="alert alert-${type}">${esc(text)}</div>` : ''; };

if (q.get('expired')) show('Sesi anda telah tamat. Sila log masuk semula.', 'warn');
if (q.get('logout')) show('Anda telah log keluar.', 'ok');
if (getToken() && getUser() && !q.get('expired') && !q.get('logout')) location.replace('dashboard.html');

async function post(body) {
  let res;
  try {
    res = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new Error('Tidak dapat menghubungi pelayan. Semak sambungan internet.'); }
  const json = await res.json().catch(() => ({ success: false, message: 'Respons pelayan tidak sah.' }));
  if (!json.success) throw new Error(json.message || 'Ralat tidak diketahui.');
  return json.data;
}

function startResendTimer(sec = 60) {
  const btn = $('#resend');
  clearInterval(timer);
  btn.disabled = true;
  let left = sec;
  btn.textContent = `Hantar semula (${left}s)`;
  timer = setInterval(() => {
    left -= 1;
    if (left <= 0) { clearInterval(timer); btn.disabled = false; btn.textContent = 'Hantar semula kod'; }
    else btn.textContent = `Hantar semula (${left}s)`;
  }, 1000);
}

async function sendCode() {
  const btn = $('button[type=submit]', emailForm);
  btn.disabled = true;
  status.textContent = 'Menghantar kod…';
  show('');
  try {
    await post({ action: 'requestCode', email });
    emailForm.hidden = true;
    codeForm.hidden = false;
    $('#code-info').textContent = `Jika ${email} berdaftar sebagai admin, kod 6 digit telah dihantar. Semak peti masuk (dan folder Spam). Kod sah 10 minit.`;
    $('#l-code').value = '';
    $('#l-code').focus();
    startResendTimer();
  } catch (err) {
    show(err.message);
  } finally {
    btn.disabled = false;
    status.textContent = '';
  }
}

emailForm.addEventListener('submit', (e) => {
  e.preventDefault();
  email = $('#l-email').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { show('Sila masukkan alamat emel yang sah.'); return; }
  sendCode();
});

codeForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('#l-code').value.replace(/\D/g, '');
  if (code.length !== 6) { show('Kod mesti 6 digit.'); return; }
  const btn = $('button[type=submit]', codeForm);
  btn.disabled = true;
  status.textContent = 'Mengesahkan kod…';
  show('');
  try {
    const d = await post({ action: 'verifyCode', email, code });
    setSession(d.token, d.user);
    status.textContent = 'Berjaya! Membuka dashboard…';
    location.replace('dashboard.html');
  } catch (err) {
    status.textContent = '';
    show(err.message);
    btn.disabled = false;
    $('#l-code').select();
  }
});

$('#l-code').addEventListener('input', (e) => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
  if (e.target.value.length === 6) codeForm.requestSubmit();
});
$('#resend').addEventListener('click', sendCode);
$('#change-email').addEventListener('click', () => { codeForm.hidden = true; emailForm.hidden = false; clearInterval(timer); $('#l-email').focus(); });
