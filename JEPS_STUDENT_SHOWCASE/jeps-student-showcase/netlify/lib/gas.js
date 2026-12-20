/**
 * netlify/lib/gas.js — Pembantu dikongsi oleh Netlify Functions
 * - Hantar permintaan bertandatangan HMAC ke Google Apps Script
 * - Sesi admin (token HMAC tanpa pangkalan data)
 * - Pengesahan Google ID token
 * - Respons JSON + header keselamatan
 */
const crypto = require('crypto');

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const STATUS_FROM_CODE = (code) => ([400, 401, 403, 404, 409, 413, 429, 500, 503].includes(Number(code)) ? Number(code) : 400);

function env(name, required = true) {
  const v = process.env[name];
  if (required && !v) throw new HttpError(500, `Pelayan belum dikonfigurasi: pemboleh ubah ${name} tiada.`);
  return v || '';
}

/** Panggil Apps Script. actor = emel admin yang SUDAH disahkan (atau null untuk awam). */
async function callGas(action, params = {}, { actor = null, ip = '' } = {}) {
  const url = env('GAS_URL');
  const secret = env('GAS_SHARED_SECRET');
  const payload = JSON.stringify({ action, params, actor, ip, nonce: crypto.randomBytes(12).toString('hex') });
  const ts = Math.floor(Date.now() / 1000).toString();
  const sig = crypto.createHmac('sha256', secret).update(`${ts}.${payload}`, 'utf8').digest('hex');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(process.env.GAS_TIMEOUT_MS || 25000));
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ payload, ts, sig }),
      redirect: 'follow',
      signal: controller.signal
    });
  } catch (e) {
    if (e.name === 'AbortError') throw new HttpError(504, 'Pelayan Google mengambil masa terlalu lama. Sila cuba lagi.');
    throw new HttpError(502, 'Tidak dapat menghubungi Google Apps Script.');
  } finally {
    clearTimeout(timeout);
  }
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch {
    throw new HttpError(502, 'Respons Apps Script tidak sah. Semak URL deployment (mesti berakhir dengan /exec) dan akses "Anyone".');
  }
  return json;
}

/** Tukar respons Apps Script kepada respons HTTP (buang medan dalaman "code") */
function fromGas(r, extraHeaders = {}) {
  const status = r && r.success ? 200 : STATUS_FROM_CODE(r && r.code);
  return json(status, { success: !!(r && r.success), message: (r && r.message) || 'Ralat', data: r && r.success ? r.data : null }, r && r.success ? extraHeaders : {});
}

const SECURITY_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cache-Control': 'no-store'
};

function json(statusCode, body, headers = {}) {
  return { statusCode, headers: { ...SECURITY_HEADERS, ...headers }, body: JSON.stringify(body) };
}

function fail(statusCode, message) {
  return json(statusCode, { success: false, message, data: null });
}

function clientIp(event) {
  const h = event.headers || {};
  return String(h['x-nf-client-connection-ip'] || (h['x-forwarded-for'] || '').split(',')[0] || '').trim().slice(0, 64);
}

/** Had kadar dalam memori (terbaik usaha — per instance function) */
const buckets = new Map();
function rateLimit(key, limit, windowMs = 60000) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now - b.start > windowMs) { buckets.set(key, { start: now, n: 1 }); return true; }
  b.n += 1;
  if (buckets.size > 5000) buckets.clear();
  return b.n <= limit;
}

/* ---------------- Sesi admin ---------------- */

const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64');

function signSession(data, ttlSec = 8 * 3600) {
  const secret = env('SESSION_SECRET');
  if (secret.length < 32) throw new HttpError(500, 'SESSION_SECRET mesti sekurang-kurangnya 32 aksara.');
  const body = b64url(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + ttlSec }));
  const sig = b64url(crypto.createHmac('sha256', secret).update(body).digest());
  return `${body}.${sig}`;
}

function verifySession(token) {
  const secret = env('SESSION_SECRET');
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = b64url(crypto.createHmac('sha256', secret).update(body).digest());
  const a = Buffer.from(sig || ''), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let data;
  try { data = JSON.parse(fromB64url(body).toString('utf8')); } catch { return null; }
  if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
  return data;
}

/* ---------------- Google Sign-In ---------------- */

/** Sahkan Google ID token melalui endpoint rasmi Google tokeninfo */
async function verifyGoogleIdToken(idToken) {
  const clientId = env('GOOGLE_CLIENT_ID');
  if (!idToken || typeof idToken !== 'string' || idToken.length > 4096) throw new HttpError(400, 'Token Google tidak sah.');
  let res;
  try {
    res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  } catch {
    throw new HttpError(502, 'Tidak dapat mengesahkan log masuk Google.');
  }
  if (!res.ok) throw new HttpError(401, 'Log masuk Google tidak sah atau telah tamat tempoh.');
  const info = await res.json();
  const now = Math.floor(Date.now() / 1000);
  if (info.aud !== clientId) throw new HttpError(401, 'Token Google bukan untuk aplikasi ini.');
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(info.iss)) throw new HttpError(401, 'Pengeluar token tidak sah.');
  if (String(info.email_verified) !== 'true') throw new HttpError(401, 'Emel Google belum disahkan.');
  if (Number(info.exp) < now) throw new HttpError(401, 'Token Google telah tamat tempoh.');
  const allowedDomain = (process.env.ALLOWED_EMAIL_DOMAIN || '').trim().toLowerCase();
  const email = String(info.email || '').toLowerCase();
  if (allowedDomain && !email.endsWith('@' + allowedDomain)) {
    throw new HttpError(403, `Hanya akaun @${allowedDomain} dibenarkan.`);
  }
  return { email, name: info.name || '', picture: info.picture || '' };
}

module.exports = { HttpError, callGas, fromGas, json, fail, clientIp, rateLimit, signSession, verifySession, verifyGoogleIdToken };
