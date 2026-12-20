/** admin/login.js — Log masuk dengan Google Identity Services (Sign in with Google) */
import { $, esc, getToken, getUser, setSession } from './core.js';

const msg = $('#login-msg');
const status = $('#login-status');
const q = new URLSearchParams(location.search);

const show = (text, type = 'error') => { msg.innerHTML = `<div class="alert alert-${type}">${esc(text)}</div>`; };

if (q.get('expired')) show('Sesi anda telah tamat. Sila log masuk semula.', 'warn');
if (q.get('logout')) show('Anda telah log keluar.', 'ok');
if (getToken() && getUser() && !q.get('expired') && !q.get('logout')) location.replace('dashboard.html');

async function onCredential(resp) {
  status.textContent = 'Mengesahkan akaun…';
  msg.innerHTML = '';
  try {
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'login', credential: resp.credential })
    });
    const json = await res.json().catch(() => ({ success: false, message: 'Respons pelayan tidak sah.' }));
    if (!json.success) throw new Error(json.message);
    setSession(json.data.token, json.data.user);
    status.textContent = 'Berjaya! Membuka dashboard…';
    location.replace('dashboard.html');
  } catch (err) {
    status.textContent = '';
    show(err.message || 'Log masuk gagal.');
  }
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.async = true; s.defer = true;
    s.onload = resolve; s.onerror = () => reject(new Error('Gagal memuatkan Google Sign-In. Semak sambungan internet.'));
    document.head.appendChild(s);
  });
}

async function init() {
  try {
    const cfgRes = await fetch('/api/admin', { headers: { Accept: 'application/json' } });
    const cfg = await cfgRes.json();
    if (!cfg?.data?.clientId) throw new Error('GOOGLE_CLIENT_ID belum ditetapkan dalam Netlify. Rujuk panduan pemasangan.');
    await loadScript('https://accounts.google.com/gsi/client');
    google.accounts.id.initialize({
      client_id: cfg.data.clientId,
      callback: onCredential,
      auto_select: false,
      cancel_on_tap_outside: true,
      ux_mode: 'popup',
      hd: cfg.data.allowedDomain || undefined
    });
    google.accounts.id.renderButton($('#gsi-btn'), { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', width: 300, locale: 'ms' });
  } catch (err) {
    show(err.message || 'Konfigurasi log masuk tidak lengkap.');
  }
}

init();
