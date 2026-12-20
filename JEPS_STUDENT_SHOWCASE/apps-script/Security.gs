/**
 * Security.gs — Pengesahan permintaan, allowlist admin, RBAC & had kadar
 *
 * Aliran keselamatan:
 *  1. Pelayar -> Netlify Function (admin log masuk dengan Google; ID token disahkan di Netlify).
 *  2. Netlify Function -> Apps Script dengan badan bertandatangan HMAC-SHA256 (shared secret).
 *  3. Apps Script menolak SEMUA permintaan tanpa tandatangan sah, dan menyemak semula
 *     emel admin dalam DATA_ADMIN untuk setiap tindakan admin (role tidak dipercayai dari frontend).
 */

function verifyRequest_(body) {
  var secret = prop_(PROP.SECRET);
  if (!secret) throw new AppError('Backend belum dikonfigurasi. Jalankan setup().', 500);
  if (!body || typeof body.payload !== 'string' || !body.ts || !body.sig) {
    throw new AppError('Permintaan tidak sah.', 401);
  }
  var ts = Number(body.ts);
  if (!isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > CONFIG.SIGNATURE_WINDOW_SEC) {
    throw new AppError('Permintaan telah tamat tempoh. Semak jam pelayan.', 401);
  }
  var expected = hmacHex_(secret, String(body.ts) + '.' + body.payload);
  if (!safeEqual_(expected, String(body.sig))) throw new AppError('Tandatangan permintaan tidak sah.', 401);

  // Halang ulang-hantar (replay)
  var cache = CacheService.getScriptCache();
  var replayKey = 'sig:' + String(body.sig).slice(0, 48);
  if (cache.get(replayKey)) throw new AppError('Permintaan berulang ditolak.', 401);
  cache.put(replayKey, '1', CONFIG.SIGNATURE_WINDOW_SEC * 2);

  var req;
  try { req = JSON.parse(body.payload); } catch (e) { throw new AppError('Format permintaan tidak sah.', 400); }
  return req;
}

function hmacHex_(key, message) {
  return bytesToHex_(Utilities.computeHmacSha256Signature(message, key, Utilities.Charset.UTF_8));
}

function safeEqual_(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  var r = 0;
  for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Cari admin aktif dalam allowlist DATA_ADMIN (cache 60s) */
function getAdmin_(email) {
  email = String(email || '').trim().toLowerCase();
  if (!email) return null;
  var cache = CacheService.getScriptCache();
  var key = 'admin:' + email;
  var hit = cache.get(key);
  if (hit) return hit === '0' ? null : JSON.parse(hit);

  var row = readAll_(SHEETS.ADMIN).filter(function (a) { return a.EMAIL.toLowerCase() === email; })[0];
  var admin = (row && row.STATUS.toUpperCase() === CONFIG.ACTIVE && CONFIG.ROLE_LEVEL[row.ROLE])
    ? { EMAIL: email, NAMA_ADMIN: row.NAMA_ADMIN, ROLE: row.ROLE }
    : null;
  cache.put(key, admin ? JSON.stringify(admin) : '0', CONFIG.ADMIN_CACHE_SEC);
  return admin;
}

function clearAdminCache_(email) {
  CacheService.getScriptCache().remove('admin:' + String(email || '').toLowerCase());
}

function hasRole_(admin, role) {
  return !!admin && (CONFIG.ROLE_LEVEL[admin.ROLE] || 0) >= (CONFIG.ROLE_LEVEL[role] || 99);
}

function requireRole_(actor, minRole) {
  if (!actor) throw new AppError('Sesi tidak sah. Sila log masuk semula.', 401);
  var admin = getAdmin_(actor);
  if (!admin) throw new AppError('Akaun anda tidak mempunyai akses pentadbir.', 403);
  if (!hasRole_(admin, minRole)) throw new AppError('Anda tidak mempunyai kebenaran untuk tindakan ini.', 403);
  return admin;
}

/** Semakan peranan dalaman (untuk operasi bercampur dalam satu tindakan) */
function assertRole_(admin, role) {
  if (!hasRole_(admin, role)) throw new AppError('Tindakan ini memerlukan peranan ' + role + '.', 403);
}

/** Had kadar ringkas per minit (CacheService) */
function rateLimit_(key, limit) {
  var cache = CacheService.getScriptCache();
  var k = 'rl:' + key + ':' + Math.floor(Date.now() / 60000);
  var n = Number(cache.get(k) || 0) + 1;
  cache.put(k, String(n), 120);
  if (n > limit) throw new AppError('Terlalu banyak permintaan. Sila tunggu sebentar.', 429);
}
