/**
 * admin-api.js — Gerbang API admin
 *   GET  /api/admin                                  -> status konfigurasi
 *   POST /api/admin {action:'requestCode', email}     -> Apps Script hantar kod 6 digit ke emel admin
 *   POST /api/admin {action:'verifyCode', email, code}-> sahkan kod, keluarkan sesi (8 jam)
 *   POST /api/admin {action, params} + Authorization: Bearer <token>
 *
 * Emel admin TIDAK pernah diambil dari badan permintaan — hanya dari sesi yang ditandatangani.
 * Apps Script menyemak semula allowlist & peranan bagi setiap tindakan.
 */
const { callGas, fromGas, json, fail, clientIp, rateLimit, signSession, verifySession, HttpError } = require('../lib/gas');

const ACTIONS = new Set([
  'getAdminDashboard', 'getFormOptions', 'getAdminArtworks', 'getAdminArtwork',
  'createArtwork', 'updateArtwork', 'deleteArtwork', 'publishArtwork', 'unpublishArtwork',
  'archiveArtwork', 'setFeatured', 'uploadImage', 'manageStudents', 'manageClasses',
  'manageSubjects', 'manageCategories', 'manageAdmins', 'getActivityLogs',
  'getSettingsAdmin', 'updateSettings'
]);

const MAX_BODY = 5.8 * 1024 * 1024; // had Netlify ~6MB

exports.handler = async (event) => {
  const ip = clientIp(event);
  try {
    if (event.httpMethod === 'GET') {
      return json(200, {
        success: true, message: 'OK',
        data: { mode: 'email-code', configured: !!(process.env.GAS_URL && process.env.GAS_SHARED_SECRET && process.env.SESSION_SECRET), allowedDomain: process.env.ALLOWED_EMAIL_DOMAIN || '' }
      });
    }
    if (event.httpMethod !== 'POST') return fail(405, 'Kaedah tidak dibenarkan.');

    const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '');
    if (raw.length > MAX_BODY) return fail(413, 'Saiz permintaan terlalu besar (had ~6MB). Kecilkan imej.');
    let body;
    try { body = JSON.parse(raw); } catch { return fail(400, 'Format JSON tidak sah.'); }
    const action = String(body.action || '');

    /* ---------- Log masuk dengan kod emel ---------- */
    if (action === 'requestCode' || action === 'verifyCode') {
      if (!rateLimit(`login:${ip}`, 20)) return fail(429, 'Terlalu banyak cubaan log masuk. Cuba lagi sebentar.');
      const email = String(body.email || '').trim().toLowerCase().slice(0, 200);
      const domain = (process.env.ALLOWED_EMAIL_DOMAIN || '').trim().toLowerCase();
      if (domain && !email.endsWith('@' + domain)) return fail(403, `Hanya emel @${domain} dibenarkan.`);
      if (action === 'requestCode') return fromGas(await callGas('requestLoginCode', { email }, { ip }));
      const r = await callGas('verifyLoginCode', { email, code: String(body.code || '').slice(0, 10) }, { ip });
      if (!r.success) return fromGas(r);
      const user = { email: r.data.email, name: r.data.name, role: r.data.role };
      const token = signSession({ email: user.email, role: user.role });
      return json(200, { success: true, message: 'Log masuk berjaya', data: { token, user, expiresIn: 8 * 3600 } });
    }

    /* ---------- Tindakan admin ---------- */
    if (!ACTIONS.has(action)) return fail(400, 'Tindakan tidak sah.');
    const auth = (event.headers && (event.headers.authorization || event.headers.Authorization)) || '';
    const session = verifySession(auth.replace(/^Bearer\s+/i, ''));
    if (!session) return fail(401, 'Sesi tamat atau tidak sah. Sila log masuk semula.');
    const limited = action === 'uploadImage'
      ? !rateLimit(`upl:${session.email}`, 40)
      : !rateLimit(`adm:${session.email}`, 150);
    if (limited) return fail(429, 'Terlalu banyak permintaan. Sila tunggu seminit.');

    const params = body.params && typeof body.params === 'object' && !Array.isArray(body.params) ? body.params : {};
    const r = await callGas(action, params, { actor: session.email, ip });
    return fromGas(r);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (!(e instanceof HttpError)) console.error(e);
    return fail(status, e instanceof HttpError ? e.message : 'Ralat pelayan.');
  }
};
