/**
 * Admin.gs — Log masuk, dashboard, pengurusan karya, pentadbir & tetapan
 */

/* ---------------- Log masuk ---------------- */

/** actor = emel yang SUDAH disahkan oleh Google (ID token) di Netlify Function */
function adminLogin(actor, ip) {
  var email = String(actor || '').trim().toLowerCase();
  if (!isEmail_(email)) throw new AppError('Emel log masuk tidak sah.', 401);
  rateLimit_('login:' + email, 20);
  clearAdminCache_(email);
  var admin = getAdmin_(email);
  if (!admin) {
    logActivity_(email, 'LOGIN_DENIED', '', 'Cubaan log masuk tanpa kebenaran' + (ip ? ' dari ' + ip : ''));
    throw new AppError('Akaun ' + email + ' tidak dibenarkan mengakses panel admin. Hubungi Super Admin.', 403);
  }
  logActivity_(email, 'LOGIN', '', 'Log masuk berjaya');
  return { email: admin.EMAIL, name: admin.NAMA_ADMIN, role: admin.ROLE };
}

/* ---------------- Dashboard ---------------- */

function getAdminDashboard(p, admin) {
  var stats = adminStats_();
  var recent = readAll_(SHEETS.KARYA).slice().sort(function (a, b) { return a.UPDATED_AT < b.UPDATED_AT ? 1 : -1; })
    .slice(0, 8).map(adminRow_);
  var logs = hasRole_(admin, 'ADMIN') ? readAll_(SHEETS.LOG).slice(-8).reverse().map(function (l) {
    return { timestamp: l.TIMESTAMP, email: l.EMAIL_ADMIN, action: l.ACTION, description: l.DESCRIPTION };
  }) : [];
  return { stats: stats, recent: recent, logs: logs, user: { email: admin.EMAIL, name: admin.NAMA_ADMIN, role: admin.ROLE } };
}

/** Pilihan untuk borang muat naik */
function getFormOptions(p, admin) {
  return {
    students: readAll_(SHEETS.MURID).filter(function (m) { return m.STATUS !== CONFIG.INACTIVE; }).map(function (m) {
      return { id: m.ID_MURID, name: m.NAMA_PENUH, tahun: m.TAHUN, kelas: m.KELAS, consent: yes_(m.PUBLIC_CONSENT) ? 'YA' : 'TIDAK', display: m.STATUS_PAPARAN };
    }).sort(function (a, b) { return a.name.localeCompare(b.name); }),
    subjects: getSubjects(),
    categories: getCategories(),
    classes: getClasses(),
    collections: collections_(),
    role: admin.ROLE,
    limits: { maxImages: CONFIG.MAX_IMAGES, maxBytes: CONFIG.MAX_IMAGE_BYTES, mime: CONFIG.ALLOWED_MIME }
  };
}

/* ---------------- Karya: senarai & butiran ---------------- */

function adminRow_(k) {
  var imgs = parseImages_(k.DRIVE_FILE_ID);
  var isPub = k.STATUS === CONFIG.STATUS.PUBLISHED;
  return {
    id: k.ID_KARYA, title: k.TAJUK_KARYA, studentId: k.ID_MURID, student: k.NAMA_MURID, tahun: k.TAHUN, kelas: k.KELAS,
    subject: k.SUBJEK, subjectCode: k.KOD_SUBJEK, category: k.KATEGORI, status: k.STATUS, featured: featuredLabel_(k.FEATURED),
    consent: k.PERSETUJUAN, uploaded: k.TARIKH_UPLOAD, updated: k.UPDATED_AT, createdBy: k.CREATED_BY,
    imageCount: imgs.length, thumb: (isPub && imgs[0]) ? imgUrl_(imgs[0].t || imgs[0].f, 320) : ''
  };
}

/** getAdminArtworks — params: q, status, subjek, tahun, featured, page, limit */
function getAdminArtworks(p) {
  var q = normalize_(p.q), status = String(p.status || '').toUpperCase(), subjek = String(p.subjek || ''), tahun = String(p.tahun || '');
  var list = readAll_(SHEETS.KARYA).filter(function (k) {
    if (status && k.STATUS !== status) return false;
    if (subjek && k.KOD_SUBJEK !== subjek) return false;
    if (tahun && k.TAHUN !== tahun) return false;
    if (String(p.featured || '') === '1' && !featuredLabel_(k.FEATURED)) return false;
    if (q && normalize_([k.TAJUK_KARYA, k.NAMA_MURID, k.ID_KARYA, k.KELAS].join(' ')).indexOf(q) === -1) return false;
    return true;
  }).sort(function (a, b) { return a.TARIKH_UPLOAD < b.TARIKH_UPLOAD ? 1 : -1; }).map(adminRow_);
  return paginate_(list, clampInt_(p.page, 1, 100000, 1), clampInt_(p.limit, 5, 100, 20));
}

function findArtwork_(id) {
  var k = readAll_(SHEETS.KARYA).filter(function (r) { return r.ID_KARYA === String(id || '').trim(); })[0];
  if (!k) throw new AppError('Karya tidak ditemui.', 404);
  return k;
}

/** getAdminArtwork — params: id. Pratonton imej dihantar sebagai data URL (fail mungkin peribadi). */
function getAdminArtwork(p) {
  var k = findArtwork_(p.id);
  var data = stripRow_(k);
  data.images = parseImages_(k.DRIVE_FILE_ID).map(function (i) {
    return { f: i.f, t: i.t, preview: previewDataUrl_(i.t || i.f) };
  });
  return data;
}

/* ---------------- Karya: cipta & kemas kini ---------------- */

function buildArtwork_(d, admin, existing) {
  var student = readAll_(SHEETS.MURID).filter(function (m) { return m.ID_MURID === String(d.ID_MURID || '').trim(); })[0];
  if (!student) throw new AppError('Sila pilih murid yang sah.');

  var subj = readAll_(SHEETS.SUBJEK).filter(function (s) { return s.KOD_SUBJEK === String(d.KOD_SUBJEK || '').trim(); })[0];
  if (!subj || (subj.STATUS !== CONFIG.ACTIVE && !(existing && existing.KOD_SUBJEK === subj.KOD_SUBJEK))) throw new AppError('Sila pilih subjek yang sah.');

  var catName = cleanText_(d.KATEGORI);
  var cat = readAll_(SHEETS.KATEGORI).filter(function (c) { return c.NAMA_KATEGORI === catName; })[0];
  if (!cat || (cat.STATUS !== CONFIG.ACTIVE && !(existing && existing.KATEGORI === cat.NAMA_KATEGORI))) throw new AppError('Sila pilih kategori yang sah.');

  var created = String(d.TARIKH_KARYA || '').trim();
  if (!isDate_(created)) throw new AppError('Tarikh karya tidak sah (format YYYY-MM-DD).');
  if (created > today_()) throw new AppError('Tarikh karya tidak boleh pada masa hadapan.');

  // Imej: 1–5, ID mesti sah. Imej BARU mesti berada dalam 02_DRAFT (dimuat naik melalui sistem ini).
  var imgs = Array.isArray(d.images) ? d.images : [];
  if (!imgs.length) throw new AppError('Sekurang-kurangnya satu imej diperlukan.');
  if (imgs.length > CONFIG.MAX_IMAGES) throw new AppError('Maksimum ' + CONFIG.MAX_IMAGES + ' imej bagi setiap karya.');
  var old = existing ? parseImages_(existing.DRIVE_FILE_ID) : [];
  var oldIds = old.map(function (i) { return i.f; });
  var F = folders_();
  var seen = {};
  var images = imgs.map(function (i) {
    var f = String(i && i.f || ''), t = String(i && i.t || '');
    if (!isDriveId_(f) || (t && !isDriveId_(t))) throw new AppError('ID imej tidak sah.');
    if (seen[f]) throw new AppError('Imej yang sama dipilih dua kali.');
    seen[f] = 1;
    if (oldIds.indexOf(f) === -1) {
      if (!isInFolder_(f, F.DRAFT)) throw new AppError('Imej baharu tidak sah. Sila muat naik semula.');
      if (t && !isInFolder_(t, F.THUMBNAILS)) throw new AppError('Thumbnail tidak sah. Sila muat naik semula.');
    } else {
      t = old[oldIds.indexOf(f)].t; // kekalkan thumbnail asal
    }
    return { f: f, t: t };
  });

  var status = oneOf_(d.STATUS, [CONFIG.STATUS.DRAFT, CONFIG.STATUS.PUBLISHED, CONFIG.STATUS.ARCHIVED], 'Status', CONFIG.STATUS.DRAFT);
  var prevStatus = existing ? existing.STATUS : CONFIG.STATUS.DRAFT;
  if (status !== prevStatus && status !== CONFIG.STATUS.DRAFT) assertRole_(admin, 'ADMIN');
  if (existing && prevStatus !== CONFIG.STATUS.DRAFT && !hasRole_(admin, 'ADMIN')) {
    throw new AppError('Editor hanya boleh menyunting karya berstatus DRAF.', 403);
  }

  var consent = oneOf_(d.PERSETUJUAN, ['YA', 'TIDAK'], 'Pengesahan persetujuan', 'TIDAK');

  var featured = existing ? (existing.FEATURED || 'TIDAK') : 'TIDAK';
  if (d.FEATURED !== undefined && hasRole_(admin, 'ADMIN')) featured = validFeatured_(d.FEATURED);

  var obj = {
    ID_MURID: student.ID_MURID,
    NAMA_MURID: student.NAMA_PENUH,
    TAHUN: existing && existing.ID_MURID === student.ID_MURID ? existing.TAHUN : student.TAHUN,
    KELAS: existing && existing.ID_MURID === student.ID_MURID ? existing.KELAS : student.KELAS,
    KOD_SUBJEK: subj.KOD_SUBJEK,
    SUBJEK: subj.NAMA_SUBJEK,
    KATEGORI: cat.NAMA_KATEGORI,
    TAJUK_KARYA: str_(d.TAJUK_KARYA, 'Tajuk karya', { required: true, min: 3, max: 150 }),
    DESKRIPSI: str_(d.DESKRIPSI, 'Deskripsi', { required: true, min: 10, max: 3000, multiline: true }),
    OBJEKTIF: str_(d.OBJEKTIF, 'Objektif pembelajaran', { max: 1500, multiline: true }),
    KEMAHIRAN: str_(d.KEMAHIRAN, 'Kemahiran', { max: 1000, multiline: true }),
    TARIKH_KARYA: created,
    DRIVE_FILE_ID: serializeImages_(images),
    GAMBAR_URL: images.map(function (i) { return imgUrl_(i.f, 1600); }).join('|'),
    THUMBNAIL_URL: images.map(function (i) { return imgUrl_(i.t || i.f, 640); }).join('|'),
    STATUS: status,
    FEATURED: featured,
    PERSETUJUAN: consent,
    UPDATED_AT: now_()
  };
  if (status === CONFIG.STATUS.PUBLISHED) ensurePublishable_(obj, student);

  var dup = readAll_(SHEETS.KARYA).some(function (k) {
    return k.ID_MURID === obj.ID_MURID && normalize_(k.TAJUK_KARYA) === normalize_(obj.TAJUK_KARYA) && (!existing || k.ID_KARYA !== existing.ID_KARYA);
  });
  if (dup) throw new AppError('Murid ini sudah mempunyai karya dengan tajuk yang sama.');

  var removed = old.filter(function (i) { return !seen[i.f]; });
  return { obj: obj, student: student, removed: removed };
}

function ensurePublishable_(k, student) {
  if (!yes_(k.PERSETUJUAN)) throw new AppError('Tidak boleh terbit: sila sahkan persetujuan paparan awam bagi karya ini.');
  if (!student || !yes_(student.PUBLIC_CONSENT)) throw new AppError('Tidak boleh terbit: murid ini belum mempunyai PUBLIC_CONSENT = YA. Kemas kini di Urus Murid.');
  if (!parseImages_(k.DRIVE_FILE_ID).length) throw new AppError('Tidak boleh terbit: tiada imej.');
}

function validFeatured_(v) {
  v = cleanText_(v, false, 60);
  if (!v || v.toUpperCase() === 'TIDAK') return 'TIDAK';
  if (collections_().indexOf(v) === -1) throw new AppError('Koleksi pilihan tidak sah.');
  return v;
}

/** createArtwork — params: { data } */
function createArtwork(p, admin) {
  return withLock_(function () {
    var b = buildArtwork_(p.data || {}, admin, null);
    var obj = b.obj;
    obj.ID_KARYA = genId_('KRY');
    obj.TARIKH_UPLOAD = now_();
    obj.CREATED_BY = admin.EMAIL;
    applyVisibility_(obj, b.student);
    insert_(SHEETS.KARYA, obj);
    logActivity_(admin.EMAIL, 'CREATE_ARTWORK', obj.ID_KARYA, obj.TAJUK_KARYA + ' — ' + obj.STATUS);
    return { id: obj.ID_KARYA, status: obj.STATUS };
  });
}

/** updateArtwork — params: { id, data } */
function updateArtwork(p, admin) {
  return withLock_(function () {
    var existing = findArtwork_(p.id);
    var b = buildArtwork_(p.data || {}, admin, existing);
    var next = Object.assign({}, existing, b.obj);
    applyVisibility_(next, b.student);
    update_(SHEETS.KARYA, existing, b.obj);
    if (b.removed.length) trashImages_(b.removed);
    logActivity_(admin.EMAIL, 'UPDATE_ARTWORK', existing.ID_KARYA, b.obj.TAJUK_KARYA + ' — ' + b.obj.STATUS + (b.removed.length ? ' (' + b.removed.length + ' imej dibuang)' : ''));
    return { id: existing.ID_KARYA, status: b.obj.STATUS };
  });
}

function changeStatus_(id, status, admin, logAction) {
  return withLock_(function () {
    var k = findArtwork_(id);
    var student = readAll_(SHEETS.MURID).filter(function (m) { return m.ID_MURID === k.ID_MURID; })[0];
    var changes = { STATUS: status, UPDATED_AT: now_() };
    if (status !== CONFIG.STATUS.PUBLISHED) changes.FEATURED = status === CONFIG.STATUS.ARCHIVED ? 'TIDAK' : k.FEATURED;
    var next = Object.assign({}, k, changes);
    if (status === CONFIG.STATUS.PUBLISHED) ensurePublishable_(next, student);
    applyVisibility_(next, student);
    update_(SHEETS.KARYA, k, changes);
    logActivity_(admin.EMAIL, logAction, k.ID_KARYA, k.TAJUK_KARYA);
    return { id: k.ID_KARYA, status: status };
  });
}

function publishArtwork(p, admin) { return changeStatus_(p.id, CONFIG.STATUS.PUBLISHED, admin, 'PUBLISH_ARTWORK'); }
function unpublishArtwork(p, admin) { return changeStatus_(p.id, CONFIG.STATUS.DRAFT, admin, 'UNPUBLISH_ARTWORK'); }
function archiveArtwork(p, admin) { return changeStatus_(p.id, CONFIG.STATUS.ARCHIVED, admin, 'ARCHIVE_ARTWORK'); }

/** setFeatured — params: { id, label } (label = nama koleksi atau "TIDAK") */
function setFeatured(p, admin) {
  return withLock_(function () {
    var k = findArtwork_(p.id);
    var label = validFeatured_(p.label);
    update_(SHEETS.KARYA, k, { FEATURED: label, UPDATED_AT: now_() });
    logActivity_(admin.EMAIL, 'SET_FEATURED', k.ID_KARYA, k.TAJUK_KARYA + ' → ' + label);
    return { id: k.ID_KARYA, featured: featuredLabel_(label) };
  });
}

/** deleteArtwork — params: { id }. Fail Drive dipindah ke Trash (boleh dipulihkan 30 hari). */
function deleteArtwork(p, admin) {
  return withLock_(function () {
    var k = findArtwork_(p.id);
    trashImages_(parseImages_(k.DRIVE_FILE_ID));
    deleteRow_(SHEETS.KARYA, k);
    logActivity_(admin.EMAIL, 'DELETE_ARTWORK', k.ID_KARYA, k.TAJUK_KARYA + ' (' + k.NAMA_MURID + ')');
    return { deleted: k.ID_KARYA };
  });
}

/* ---------------- Pentadbir (SUPER_ADMIN) ---------------- */

function manageAdmins(p, admin) {
  var op = String(p.op || 'list');
  if (op === 'list') return { items: readAll_(SHEETS.ADMIN).map(stripRow_) };

  return withLock_(function () {
    var list = readAll_(SHEETS.ADMIN);
    var roles = Object.keys(CONFIG.ROLE_LEVEL);
    var d = p.data || {};
    var target = String(p.id || d.EMAIL || '').trim().toLowerCase();
    var existing = list.filter(function (a) { return a.EMAIL.toLowerCase() === target; })[0];
    var self = target === admin.EMAIL;
    var activeSupers = function (rows) {
      return rows.filter(function (a) { return a.ROLE === 'SUPER_ADMIN' && a.STATUS === CONFIG.ACTIVE; }).length;
    };

    if (op === 'create') {
      if (!isEmail_(target)) throw new AppError('Emel tidak sah.');
      if (existing) throw new AppError('Emel ini sudah dalam senarai pentadbir.');
      var obj = {
        EMAIL: target,
        NAMA_ADMIN: str_(d.NAMA_ADMIN, 'Nama', { required: true, min: 2, max: 80 }),
        ROLE: oneOf_(d.ROLE, roles, 'Peranan'),
        STATUS: oneOf_(d.STATUS, [CONFIG.ACTIVE, CONFIG.INACTIVE], 'Status', CONFIG.ACTIVE)
      };
      insert_(SHEETS.ADMIN, obj);
      clearAdminCache_(target);
      logActivity_(admin.EMAIL, 'CREATE_ADMIN', target, obj.ROLE);
      return { item: obj };
    }

    if (!existing) throw new AppError('Pentadbir tidak ditemui.', 404);

    if (op === 'update') {
      var upd = {
        NAMA_ADMIN: str_(d.NAMA_ADMIN, 'Nama', { required: true, min: 2, max: 80 }),
        ROLE: oneOf_(d.ROLE, roles, 'Peranan'),
        STATUS: oneOf_(d.STATUS, [CONFIG.ACTIVE, CONFIG.INACTIVE], 'Status')
      };
      if (self && (upd.ROLE !== 'SUPER_ADMIN' || upd.STATUS !== CONFIG.ACTIVE)) throw new AppError('Anda tidak boleh menurunkan peranan atau menyahaktifkan akaun sendiri.');
      var after = list.map(function (a) { return a.EMAIL.toLowerCase() === target ? Object.assign({}, a, upd) : a; });
      if (!activeSupers(after)) throw new AppError('Mesti ada sekurang-kurangnya seorang SUPER_ADMIN aktif.');
      update_(SHEETS.ADMIN, existing, upd);
      clearAdminCache_(target);
      logActivity_(admin.EMAIL, 'UPDATE_ADMIN', target, upd.ROLE + ' / ' + upd.STATUS);
      return { item: Object.assign({ EMAIL: target }, upd) };
    }

    if (op === 'delete') {
      if (self) throw new AppError('Anda tidak boleh memadam akaun sendiri.');
      var remain = list.filter(function (a) { return a.EMAIL.toLowerCase() !== target; });
      if (!activeSupers(remain)) throw new AppError('Mesti ada sekurang-kurangnya seorang SUPER_ADMIN aktif.');
      deleteRow_(SHEETS.ADMIN, existing);
      clearAdminCache_(target);
      logActivity_(admin.EMAIL, 'DELETE_ADMIN', target, 'Akses pentadbir dibuang');
      return { deleted: target };
    }
    throw new AppError('Operasi tidak sah.');
  });
}

/* ---------------- Tetapan laman ---------------- */

function settingsMap_() {
  if (__memo.settings) return __memo.settings;
  var m = {};
  DEFAULT_SETTINGS.forEach(function (s) { m[s[0]] = s[1]; });
  readAll_(SHEETS.TETAPAN).forEach(function (r) { if (r.SETTING) m[r.SETTING] = r.VALUE; });
  __memo.settings = m;
  return m;
}

/** getSettings — awam, hanya kunci yang dibenarkan */
function getSettings() {
  var m = settingsMap_(), out = {};
  PUBLIC_SETTING_KEYS.forEach(function (k) { out[k] = m[k] || ''; });
  return out;
}

function getSettingsAdmin() {
  return { settings: settingsMap_(), keys: DEFAULT_SETTINGS.map(function (s) { return s[0]; }) };
}

/** updateSettings — params: { settings: {KEY: VALUE} } */
function updateSettings(p, admin) {
  var input = p.settings || {};
  var allowed = DEFAULT_SETTINGS.map(function (s) { return s[0]; });
  var clean = {};
  Object.keys(input).forEach(function (k) {
    if (allowed.indexOf(k) === -1) return;
    var v = cleanText_(input[k], k === 'INTRO', 600);
    if (k === 'ITEMS_PER_PAGE') v = String(clampInt_(v, 6, CONFIG.MAX_PAGE_SIZE, 12));
    if (k === 'HERO_IMAGE_URL' && v && !/^https:\/\/[^\s"'<>]+$/.test(v)) throw new AppError('URL imej hero mesti bermula dengan https://');
    if (k === 'CONTACT_EMAIL' && v && !isEmail_(v)) throw new AppError('Emel hubungan tidak sah.');
    if (k === 'FEATURED_COLLECTIONS') {
      v = v.split(',').map(function (s) { return cleanText_(s, false, 60); }).filter(String).join(',');
      if (!v) throw new AppError('Sekurang-kurangnya satu koleksi pilihan diperlukan.');
    }
    if ((k === 'SITE_TITLE' || k === 'SCHOOL_NAME') && !v) throw new AppError(k + ' tidak boleh kosong.');
    clean[k] = v;
  });
  return withLock_(function () {
    var rows = indexBy_(readAll_(SHEETS.TETAPAN), 'SETTING');
    var add = [];
    Object.keys(clean).forEach(function (k) {
      if (rows[k]) update_(SHEETS.TETAPAN, rows[k], { VALUE: clean[k] });
      else add.push({ SETTING: k, VALUE: clean[k] });
    });
    insert_(SHEETS.TETAPAN, add);
    __memo.settings = null;
    logActivity_(admin.EMAIL, 'UPDATE_SETTINGS', '', Object.keys(clean).join(', '));
    return { settings: settingsMap_() };
  });
}
