/**
 * Utils.gs — Fungsi utiliti umum
 */

/** Memo per-execution (dikosongkan setiap kali skrip dijalankan) */
var __memo = {};

/** Ralat yang selamat dipaparkan kepada pengguna */
function AppError(message, code) {
  this.name = 'AppError';
  this.message = message;
  this.code = code || 400;
  this.stack = (new Error(message)).stack;
}
AppError.prototype = Object.create(Error.prototype);
AppError.prototype.constructor = AppError;

function ok_(data, message) {
  return { success: true, message: message || 'Operation successful', data: data === undefined ? {} : data };
}

function fail_(message, code) {
  return { success: false, message: message || 'Ralat tidak diketahui', data: null, code: code || 400 };
}

function handleError_(err) {
  if (err && err.name === 'AppError') return fail_(err.message, err.code);
  console.error(err && err.stack ? err.stack : err);
  return fail_('Ralat dalaman pelayan. Sila cuba lagi atau hubungi pentadbir.', 500);
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

function setProp_(key, value) {
  PropertiesService.getScriptProperties().setProperty(key, String(value));
}

function fmtDate_(d, pattern) {
  return Utilities.formatDate(d, CONFIG.TIMEZONE, pattern || 'yyyy-MM-dd HH:mm:ss');
}

function now_() { return fmtDate_(new Date(), 'yyyy-MM-dd HH:mm:ss'); }
function today_() { return fmtDate_(new Date(), 'yyyy-MM-dd'); }

/** ID unik: PREFIX-yyMMdd-XXXXXX */
function genId_(prefix) {
  var rand = Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase();
  return prefix + '-' + fmtDate_(new Date(), 'yyMMdd') + '-' + rand;
}

/** Bersihkan teks: buang aksara kawalan, had panjang */
function cleanText_(value, multiline, max) {
  if (value === null || value === undefined) return '';
  var s = String(value);
  s = multiline
    ? s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
    : s.replace(/[\u0000-\u001F\u007F]/g, ' ');
  s = s.replace(/[<>]/g, function (c) { return c === '<' ? '‹' : '›'; }).trim();
  if (!multiline) s = s.replace(/\s{2,}/g, ' ');
  if (max && s.length > max) s = s.slice(0, max);
  return s;
}

/** Validasi rentetan dengan mesej mesra */
function str_(value, label, opt) {
  opt = opt || {};
  var s = cleanText_(value, opt.multiline);
  if (opt.required && !s) throw new AppError(label + ' diperlukan.');
  if (s && opt.min && s.length < opt.min) throw new AppError(label + ' mesti sekurang-kurangnya ' + opt.min + ' aksara.');
  if (opt.max && s.length > opt.max) throw new AppError(label + ' tidak boleh melebihi ' + opt.max + ' aksara.');
  return s;
}

function oneOf_(value, list, label, def) {
  var v = String(value === undefined || value === null ? '' : value).trim().toUpperCase();
  if (!v && def !== undefined) return def;
  if (list.indexOf(v) === -1) throw new AppError(label + ' tidak sah. Pilihan: ' + list.join(', '));
  return v;
}

function yes_(v) { return String(v || '').trim().toUpperCase() === 'YA'; }

function clampInt_(v, min, max, def) {
  var n = parseInt(v, 10);
  if (isNaN(n)) return def;
  return Math.min(max, Math.max(min, n));
}

function indexBy_(arr, key) {
  var m = {};
  for (var i = 0; i < arr.length; i++) m[arr[i][key]] = arr[i];
  return m;
}

function normalize_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}

function datePart_(s) { return String(s || '').slice(0, 10); }

function isDate_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  var d = new Date(s + 'T00:00:00Z'); // UTC — elak anjakan zon waktu (Asia/Kuala_Lumpur = UTC+8)
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function isEmail_(s) { return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(String(s || '')); }

function bytesToHex_(bytes) {
  var out = [];
  for (var i = 0; i < bytes.length; i++) out.push(('0' + (bytes[i] & 0xff).toString(16)).slice(-2));
  return out.join('');
}

function hashKey_(obj) {
  return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(obj)));
}

function paginate_(list, page, limit) {
  var total = list.length;
  var pages = Math.max(1, Math.ceil(total / limit));
  page = Math.min(Math.max(1, page), pages);
  return { items: list.slice((page - 1) * limit, page * limit), total: total, page: page, pages: pages, limit: limit };
}

/** URL imej Drive (fail mesti dikongsi "Anyone with the link") */
function imgUrl_(id, width) {
  return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(id) + '=w' + (width || 1600);
}
function imgFallback_(id, width) {
  return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + (width || 1600);
}

/** DRIVE_FILE_ID disimpan sebagai "fullId:thumbId|fullId:thumbId" */
function parseImages_(cell) {
  return String(cell || '').split('|').map(function (p) { return p.trim(); }).filter(String).map(function (p) {
    var parts = p.split(':');
    return { f: parts[0], t: parts[1] || '' };
  });
}
function serializeImages_(list) {
  return list.map(function (i) { return i.f + (i.t ? ':' + i.t : ''); }).join('|');
}
function isDriveId_(id) { return /^[A-Za-z0-9_-]{10,200}$/.test(String(id || '')); }

/** Nama paparan murid ikut STATUS_PAPARAN */
function displayName_(s) {
  if (!s) return 'Murid SK Jalan Empat';
  var mode = String(s.STATUS_PAPARAN || 'PENUH').toUpperCase();
  if (mode === 'SEMBUNYI') return 'Murid Tahun ' + s.TAHUN;
  if (mode === 'SINGKATAN') {
    var words = String(s.NAMA_PENUH).split(/\s+/).filter(String);
    var stop = ['bin', 'binti', 'bt', 'b.', 'bte', 'a/l', 'a/p', 'anak'];
    var first = words.shift() || '';
    var initials = words.filter(function (w) { return stop.indexOf(w.toLowerCase()) === -1; })
      .map(function (w) { return w.charAt(0).toUpperCase() + '.'; }).slice(0, 3).join(' ');
    return (first + ' ' + initials).trim();
  }
  return s.NAMA_PENUH;
}
