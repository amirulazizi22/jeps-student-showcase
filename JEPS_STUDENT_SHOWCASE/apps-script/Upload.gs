/**
 * Upload.gs — Struktur folder Drive, muat naik imej & kawalan perkongsian fail
 *
 * Folder utama SENTIASA peribadi. Hanya fail imej karya yang PUBLISHED + ada persetujuan
 * dikongsi secara individu sebagai "Anyone with the link — Viewer".
 */

function folders_() {
  var raw = prop_(PROP.FOLDER_IDS);
  if (!raw) throw new AppError('Folder Drive belum disediakan. Jalankan setup().', 500);
  return JSON.parse(raw);
}

function getOrCreateFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function initDrive_() {
  var root = null;
  var rootId = prop_(PROP.ROOT_FOLDER_ID);
  if (rootId) { try { root = DriveApp.getFolderById(rootId); } catch (e) { root = null; } }
  if (!root) {
    root = DriveApp.createFolder(CONFIG.ROOT_FOLDER_NAME);
    setProp_(PROP.ROOT_FOLDER_ID, root.getId());
  }
  try { root.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) { console.warn(e); }

  var ids = {};
  Object.keys(FOLDER_TREE).forEach(function (key) {
    ids[key] = getOrCreateFolder_(root, FOLDER_TREE[key]).getId();
  });
  var pub = DriveApp.getFolderById(ids.PUBLISHED);
  PUBLISHED_SUBFOLDERS.forEach(function (name) {
    ids['PUB_' + name] = getOrCreateFolder_(pub, name).getId();
  });
  setProp_(PROP.FOLDER_IDS, JSON.stringify(ids));
  return root;
}

function categoryFolderKey_(category) {
  for (var i = 0; i < CATEGORY_FOLDER_RULES.length; i++) {
    if (CATEGORY_FOLDER_RULES[i].re.test(category || '')) return 'PUB_' + CATEGORY_FOLDER_RULES[i].folder;
  }
  return 'PUB_OTHERS';
}

/** Nyahkod & sahkan imej base64 (jenis sebenar disemak melalui "magic bytes") */
function decodeImage_(b64, mime, maxBytes, label) {
  mime = String(mime || '').toLowerCase();
  if (CONFIG.ALLOWED_MIME.indexOf(mime) === -1) throw new AppError(label + ': format tidak disokong. Guna JPG, PNG atau WEBP.');
  var data = String(b64 || '').replace(/^data:[^;]+;base64,/, '');
  if (!data) throw new AppError(label + ': data imej kosong.');
  var bytes;
  try { bytes = Utilities.base64Decode(data); } catch (e) { throw new AppError(label + ': data imej rosak.'); }
  if (bytes.length > maxBytes) throw new AppError(label + ': saiz melebihi ' + Math.round(maxBytes / 1048576) + 'MB.');
  var b = function (i) { return bytes[i] & 0xff; };
  var isJpg = b(0) === 0xFF && b(1) === 0xD8 && b(2) === 0xFF;
  var isPng = b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4E && b(3) === 0x47;
  var isWebp = b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45 && b(10) === 0x42 && b(11) === 0x50;
  var real = isJpg ? 'image/jpeg' : isPng ? 'image/png' : isWebp ? 'image/webp' : '';
  if (!real) throw new AppError(label + ': kandungan fail bukan imej yang sah.');
  return { bytes: bytes, mime: real };
}

/**
 * uploadImage — params: { name, mime, data (base64), thumbMime, thumb (base64) }
 * Fail disimpan dalam 02_DRAFT (peribadi) + thumbnail dalam 03_THUMBNAILS.
 */
function uploadImage(p, admin) {
  rateLimit_('upl:' + admin.EMAIL, CONFIG.RATE.UPLOAD_PER_MIN);
  var full = decodeImage_(p.data, p.mime, CONFIG.MAX_IMAGE_BYTES, 'Imej');
  var thumb = p.thumb ? decodeImage_(p.thumb, p.thumbMime || 'image/jpeg', CONFIG.MAX_THUMB_BYTES, 'Thumbnail') : null;
  var F = folders_();
  var base = genId_('IMG');
  var safeName = cleanText_(p.name, false, 60).replace(/[^\w.\-]+/g, '_') || 'karya';
  var ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

  var fullFile = DriveApp.getFolderById(F.DRAFT).createFile(
    Utilities.newBlob(full.bytes, full.mime, base + '_' + safeName.replace(/\.[^.]+$/, '') + ext[full.mime]));
  fullFile.setDescription('JEPS upload oleh ' + admin.EMAIL + ' pada ' + now_());

  var thumbId = '';
  if (thumb) {
    var tf = DriveApp.getFolderById(F.THUMBNAILS).createFile(Utilities.newBlob(thumb.bytes, thumb.mime, base + '_thumb' + ext[thumb.mime]));
    tf.setDescription('Thumbnail untuk ' + fullFile.getId());
    thumbId = tf.getId();
  }
  logActivity_(admin.EMAIL, 'UPLOAD_IMAGE', fullFile.getId(), safeName + ' (' + Math.round(full.bytes.length / 1024) + 'KB)');
  return { f: fullFile.getId(), t: thumbId, bytes: full.bytes.length };
}

function isInFolder_(fileId, folderId) {
  try {
    var parents = DriveApp.getFileById(fileId).getParents();
    while (parents.hasNext()) if (parents.next().getId() === folderId) return true;
  } catch (e) { return false; }
  return false;
}

/**
 * Pastikan lokasi & perkongsian fail sepadan dengan status karya.
 * Dipanggil SEBELUM rekod disimpan — jika perkongsian gagal, operasi dibatalkan.
 */
function applyVisibility_(k, student, silent) {
  var F = folders_();
  var makePublic = k.STATUS === CONFIG.STATUS.PUBLISHED && yes_(k.PERSETUJUAN) && !!student && yes_(student.PUBLIC_CONSENT);
  var target = k.STATUS === CONFIG.STATUS.PUBLISHED ? F[categoryFolderKey_(k.KATEGORI)]
    : k.STATUS === CONFIG.STATUS.ARCHIVED ? F.ARCHIVE : F.DRAFT;

  parseImages_(k.DRIVE_FILE_ID).forEach(function (img) {
    setFileState_(img.f, target, makePublic, silent);
    if (img.t) setFileState_(img.t, F.THUMBNAILS, makePublic, silent);
  });
  return makePublic;
}

function setFileState_(fileId, folderId, makePublic, silent) {
  var file;
  try { file = DriveApp.getFileById(fileId); }
  catch (e) { if (silent) return; throw new AppError('Fail imej tidak ditemui dalam Drive (' + fileId + ').'); }
  try {
    if (folderId && !isInFolder_(fileId, folderId)) file.moveTo(DriveApp.getFolderById(folderId));
  } catch (e) { console.warn('Gagal pindah fail ' + fileId + ': ' + e); }
  try {
    if (makePublic) file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    else file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) {
    if (makePublic && !silent) {
      throw new AppError('Google Drive tidak membenarkan fail dikongsi kepada umum. Jika anda guna akaun Google Workspace sekolah/MOE, minta pentadbir domain benarkan perkongsian "Anyone with the link", atau deploy Apps Script dengan akaun Gmail sekolah.');
    }
    console.warn('Gagal tukar perkongsian ' + fileId + ': ' + e);
  }
}

function trashImages_(list) {
  list.forEach(function (img) {
    [img.f, img.t].forEach(function (id) {
      if (!id) return;
      try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { console.warn('Gagal buang ' + id); }
    });
  });
}

/** Data URL thumbnail peribadi (untuk pratonton dalam admin sahaja) */
function previewDataUrl_(id) {
  try {
    var blob = DriveApp.getFileById(id).getBlob();
    if (blob.getBytes().length > CONFIG.MAX_THUMB_BYTES) return '';
    return 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes());
  } catch (e) { return ''; }
}

/**
 * Buang fail yatim (dimuat naik tetapi tidak disimpan ke mana-mana karya) yang lebih lama dari 24 jam.
 * Jalankan manual atau pasang trigger harian dengan installCleanupTrigger().
 */
function cleanupOrphans() {
  var F = folders_();
  var used = {};
  readAll_(SHEETS.KARYA).forEach(function (k) {
    parseImages_(k.DRIVE_FILE_ID).forEach(function (i) { used[i.f] = 1; if (i.t) used[i.t] = 1; });
  });
  var cutoff = Date.now() - CONFIG.ORPHAN_HOURS * 3600 * 1000;
  var removed = 0;
  [F.DRAFT, F.THUMBNAILS].forEach(function (fid) {
    var files = DriveApp.getFolderById(fid).getFiles();
    while (files.hasNext()) {
      var f = files.next();
      if (!used[f.getId()] && f.getDateCreated().getTime() < cutoff) { f.setTrashed(true); removed++; }
    }
  });
  logActivity_('system', 'CLEANUP_ORPHANS', '', removed + ' fail yatim dibuang');
  Logger.log(removed + ' fail yatim dibuang.');
  return removed;
}

function installCleanupTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'cleanupOrphans') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('cleanupOrphans').timeBased().everyDays(1).atHour(2).create();
  Logger.log('Trigger cleanupOrphans dipasang (setiap hari, 2 pagi).');
}
