/**
 * Database.gs — Akses Google Sheets (baca/tulis berkelompok), cache & inisialisasi
 */

function db_() {
  if (__memo.ss) return __memo.ss;
  var id = prop_(PROP.SPREADSHEET_ID);
  if (!id) throw new AppError('Pangkalan data belum disediakan. Jalankan fungsi setup() dalam Apps Script.', 500);
  __memo.ss = SpreadsheetApp.openById(id);
  return __memo.ss;
}

function sheet_(name) {
  var sh = db_().getSheetByName(name);
  if (!sh) throw new AppError('Helaian ' + name + ' tidak dijumpai. Jalankan setup().', 500);
  return sh;
}

/** Header sebenar dalam helaian (lajur dipadankan ikut nama, bukan kedudukan) */
function sheetHeaders_(name) {
  __memo.hdr = __memo.hdr || {};
  if (__memo.hdr[name]) return __memo.hdr[name];
  var sh = sheet_(name);
  var lastCol = Math.max(1, sh.getLastColumn());
  var hdr = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); });
  __memo.hdr[name] = hdr;
  return hdr;
}

function cellToString_(v) {
  if (v instanceof Date) {
    var hasTime = v.getHours() || v.getMinutes() || v.getSeconds();
    return fmtDate_(v, hasTime ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
  }
  return String(v === null || v === undefined ? '' : v).trim();
}

/** Baca semua rekod sebagai objek (sekali baca berkelompok) */
function readAll_(name) {
  __memo.rows = __memo.rows || {};
  if (__memo.rows[name]) return __memo.rows[name];
  var sh = sheet_(name);
  var hdr = sheetHeaders_(name);
  var last = sh.getLastRow();
  var out = [];
  if (last >= 2) {
    var values = sh.getRange(2, 1, last - 1, hdr.length).getValues();
    for (var i = 0; i < values.length; i++) {
      var r = values[i];
      if (r.join('') === '') continue;
      var o = { _row: i + 2 };
      for (var j = 0; j < hdr.length; j++) if (hdr[j]) o[hdr[j]] = cellToString_(r[j]);
      out.push(o);
    }
  }
  __memo.rows[name] = out;
  return out;
}

function invalidate_(name) {
  if (__memo.rows) delete __memo.rows[name];
}

/** Elak "formula injection" dalam Sheets */
function safeCell_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

function toRow_(name, obj) {
  return sheetHeaders_(name).map(function (h) { return safeCell_(obj[h]); });
}

/** Tambah satu atau banyak rekod sekali gus */
function insert_(name, objs) {
  if (!Array.isArray(objs)) objs = [objs];
  if (!objs.length) return;
  var sh = sheet_(name);
  var rows = objs.map(function (o) { return toRow_(name, o); });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  invalidate_(name);
}

/** Kemas kini satu rekod (rowObj mesti dari readAll_ dalam lock yang sama) */
function update_(name, rowObj, changes) {
  var merged = {};
  Object.keys(rowObj).forEach(function (k) { merged[k] = rowObj[k]; });
  Object.keys(changes || {}).forEach(function (k) { merged[k] = changes[k]; });
  var row = toRow_(name, merged);
  sheet_(name).getRange(rowObj._row, 1, 1, row.length).setValues([row]);
  invalidate_(name);
  return merged;
}

/** Kemas kini banyak rekod — tulis semula hanya julat yang terlibat */
function updateMany_(name, pairs) {
  pairs.forEach(function (p) { update_(name, p.row, p.changes); });
}

function deleteRow_(name, rowObj) {
  sheet_(name).deleteRow(rowObj._row);
  invalidate_(name);
}

/** Jalankan operasi tulis dengan kunci skrip */
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new AppError('Sistem sedang sibuk. Sila cuba sebentar lagi.', 503);
  try {
    __memo.rows = {};
    var result = fn();
    bumpCache_();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- Cache respons awam ---------------- */

function cacheVer_() { return prop_(PROP.CACHE_VER) || '1'; }
function bumpCache_() { setProp_(PROP.CACHE_VER, String(Date.now())); }
function publicCacheKey_(action, params) { return 'p:' + cacheVer_() + ':' + hashKey_([action, params]); }

function cacheGet_(key) {
  try {
    var v = CacheService.getScriptCache().get(key);
    return v ? JSON.parse(v) : null;
  } catch (e) { return null; }
}

function cachePut_(key, data) {
  try {
    var s = JSON.stringify(data);
    if (s.length < 95000) CacheService.getScriptCache().put(key, s, CONFIG.PUBLIC_CACHE_SEC);
  } catch (e) { /* abaikan — cache hanya pengoptimuman */ }
}

/* ---------------- Inisialisasi pangkalan data ---------------- */

function initDatabase_(rootFolder) {
  var ss = null;
  var id = prop_(PROP.SPREADSHEET_ID);
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(CONFIG.DB_NAME);
    setProp_(PROP.SPREADSHEET_ID, ss.getId());
    try { DriveApp.getFileById(ss.getId()).moveTo(rootFolder); } catch (e) { console.warn('Gagal pindah spreadsheet: ' + e); }
  }
  __memo.ss = ss;
  __memo.hdr = {};
  Object.keys(HEADERS).forEach(function (name) { ensureSheet_(ss, name, HEADERS[name]); });

  ['Sheet1', 'Helaian1'].forEach(function (n) {
    var def = ss.getSheetByName(n);
    if (def && ss.getSheets().length > 1 && def.getLastRow() === 0) ss.deleteSheet(def);
  });

  seedDefaults_();
  return ss.getId();
}

function ensureSheet_(ss, name, hdr) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var existing = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String).filter(String);
  var missing = hdr.filter(function (h) { return existing.indexOf(h) === -1; });
  if (missing.length) sh.getRange(1, existing.length + 1, 1, missing.length).setValues([missing]);
  var total = existing.length + missing.length;
  sh.getRange(1, 1, sh.getMaxRows(), total).setNumberFormat('@'); // teks biasa: elak tukar tarikh/nombor automatik
  sh.getRange(1, 1, 1, total).setFontWeight('bold').setBackground('#14243A').setFontColor('#FFFFFF');
  sh.setFrozenRows(1);
  delete (__memo.hdr || {})[name];
}

function seedDefaults_() {
  if (!readAll_(SHEETS.TETAPAN).length) {
    insert_(SHEETS.TETAPAN, DEFAULT_SETTINGS.map(function (s) { return { SETTING: s[0], VALUE: s[1] }; }));
  } else {
    var have = indexBy_(readAll_(SHEETS.TETAPAN), 'SETTING');
    var add = DEFAULT_SETTINGS.filter(function (s) { return !have[s[0]]; })
      .map(function (s) { return { SETTING: s[0], VALUE: s[1] }; });
    insert_(SHEETS.TETAPAN, add);
  }

  if (!readAll_(SHEETS.SUBJEK).length) {
    insert_(SHEETS.SUBJEK, DEFAULT_SUBJECTS.map(function (s) {
      return { KOD_SUBJEK: s[0], NAMA_SUBJEK: s[1], IKON: s[2], STATUS: CONFIG.ACTIVE };
    }));
  }

  if (!readAll_(SHEETS.KATEGORI).length) {
    insert_(SHEETS.KATEGORI, DEFAULT_CATEGORIES.map(function (n, i) {
      return { ID_KATEGORI: 'KAT-' + ('0' + (i + 1)).slice(-2), NAMA_KATEGORI: n, STATUS: CONFIG.ACTIVE };
    }));
  }

  if (!readAll_(SHEETS.KELAS).length) {
    var rows = [];
    Object.keys(DEFAULT_CLASS_COUNT).forEach(function (t) {
      for (var i = 1; i <= DEFAULT_CLASS_COUNT[t]; i++) {
        rows.push({ ID_KELAS: 'T' + t + '-C' + ('0' + i).slice(-2), TAHUN: String(t), NAMA_KELAS: CLASS_PREFIX + ' ' + i, STATUS: CONFIG.ACTIVE });
      }
    });
    insert_(SHEETS.KELAS, rows);
  }
}

function seedAdmin_(email) {
  email = String(email || '').toLowerCase();
  var admins = readAll_(SHEETS.ADMIN);
  if (!admins.length && email) {
    insert_(SHEETS.ADMIN, { EMAIL: email, NAMA_ADMIN: 'Super Admin', ROLE: 'SUPER_ADMIN', STATUS: CONFIG.ACTIVE });
    return true;
  }
  return false;
}
