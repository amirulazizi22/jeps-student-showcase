/**
 * Code.gs — Titik masuk Web App, penghala API & fungsi setup
 *
 * DEPLOY: Deploy > New deployment > Web app
 *   Execute as: Me   |   Who has access: Anyone
 * Semua permintaan WAJIB bertandatangan HMAC dari Netlify Function — permintaan terus ditolak.
 */

function doGet() {
  return jsonOut_(ok_({ service: CONFIG.APP_NAME, status: 'online', time: now_() }, 'JEPS API aktif'));
}

function doPost(e) {
  var res;
  try {
    var raw = e && e.postData && e.postData.contents;
    if (!raw) throw new AppError('Permintaan kosong.');
    if (raw.length > CONFIG.MAX_BODY_CHARS) throw new AppError('Saiz permintaan terlalu besar.', 413);
    var body;
    try { body = JSON.parse(raw); } catch (x) { throw new AppError('Format permintaan tidak sah.'); }
    var req = verifyRequest_(body);
    res = route_(req);
  } catch (err) {
    res = handleError_(err);
  }
  return jsonOut_(res);
}

/** Jadual tindakan API & tahap akses minimum */
function routes_() {
  return {
    // ---------- AWAM (hanya rekod PUBLISHED + persetujuan sah) ----------
    getHomeData:         { fn: getHomeData,         access: 'PUBLIC', cache: true },
    getPublicGallery:    { fn: getPublicGallery,    access: 'PUBLIC', cache: true },
    searchGallery:       { fn: searchGallery,       access: 'PUBLIC', cache: true },
    getGalleryDetail:    { fn: getGalleryDetail,    access: 'PUBLIC', cache: true },
    getFeaturedWorks:    { fn: getFeaturedWorks,    access: 'PUBLIC', cache: true },
    getStatistics:       { fn: getStatistics,       access: 'PUBLIC', cache: true },
    getSubjects:         { fn: getSubjects,         access: 'PUBLIC', cache: true },
    getClasses:          { fn: getClasses,          access: 'PUBLIC', cache: true },
    getCategories:       { fn: getCategories,       access: 'PUBLIC', cache: true },
    getFilters:          { fn: getFilters,          access: 'PUBLIC', cache: true },
    getStudentPortfolio: { fn: getStudentPortfolio, access: 'PUBLIC', cache: true },
    getPortfolioList:    { fn: getPortfolioList,    access: 'PUBLIC', cache: true },
    getSettings:         { fn: getSettings,         access: 'PUBLIC', cache: true },

    // ---------- LOG MASUK (emel sudah disahkan oleh Google di Netlify) ----------
    adminLogin:          { fn: adminLogin,          access: 'LOGIN' },

    // ---------- ADMIN ----------
    getAdminDashboard:   { fn: getAdminDashboard,   access: 'EDITOR' },
    getFormOptions:      { fn: getFormOptions,      access: 'EDITOR' },
    getAdminArtworks:    { fn: getAdminArtworks,    access: 'EDITOR' },
    getAdminArtwork:     { fn: getAdminArtwork,     access: 'EDITOR' },
    createArtwork:       { fn: createArtwork,       access: 'EDITOR' },
    updateArtwork:       { fn: updateArtwork,       access: 'EDITOR' },
    uploadImage:         { fn: uploadImage,         access: 'EDITOR' },
    manageStudents:      { fn: manageStudents,      access: 'EDITOR' },  // operasi tulis perlukan ADMIN
    publishArtwork:      { fn: publishArtwork,      access: 'ADMIN' },
    unpublishArtwork:    { fn: unpublishArtwork,    access: 'ADMIN' },
    archiveArtwork:      { fn: archiveArtwork,      access: 'ADMIN' },
    setFeatured:         { fn: setFeatured,         access: 'ADMIN' },
    deleteArtwork:       { fn: deleteArtwork,       access: 'ADMIN' },
    manageClasses:       { fn: manageClasses,       access: 'ADMIN' },
    manageSubjects:      { fn: manageSubjects,      access: 'ADMIN' },
    manageCategories:    { fn: manageCategories,    access: 'ADMIN' },
    getActivityLogs:     { fn: getActivityLogs,     access: 'ADMIN' },
    getSettingsAdmin:    { fn: getSettingsAdmin,    access: 'ADMIN' },
    updateSettings:      { fn: updateSettings,      access: 'ADMIN' },
    manageAdmins:        { fn: manageAdmins,        access: 'SUPER_ADMIN' }
  };
}

function route_(req) {
  var routes = routes_();
  var action = String(req.action || '');
  var r = Object.prototype.hasOwnProperty.call(routes, action) ? routes[action] : null;
  if (!r) throw new AppError('Tindakan tidak dikenali.', 404);
  var params = (req.params && typeof req.params === 'object' && !Array.isArray(req.params)) ? req.params : {};

  if (r.access === 'PUBLIC') {
    rateLimit_('ip:' + String(req.ip || 'unknown').slice(0, 64), CONFIG.RATE.PUBLIC_PER_MIN);
    if (r.cache) {
      var key = publicCacheKey_(action, params);
      var hit = cacheGet_(key);
      if (hit) return ok_(hit);
      var data = r.fn(params);
      cachePut_(key, data);
      return ok_(data);
    }
    return ok_(r.fn(params));
  }

  if (r.access === 'LOGIN') return ok_(adminLogin(req.actor, req.ip), 'Log masuk berjaya');

  var admin = requireRole_(req.actor, r.access);
  rateLimit_('adm:' + admin.EMAIL, CONFIG.RATE.ADMIN_PER_MIN);
  return ok_(r.fn(params, admin));
}

/* =====================================================================
 * SETUP — jalankan SEKALI dari editor Apps Script (pilih "setup" > Run)
 * ===================================================================== */
function setup() {
  var root = initDrive_();
  var ssId = initDatabase_(root);
  if (!prop_(PROP.SECRET)) setProp_(PROP.SECRET, newSecret_());
  var me = Session.getEffectiveUser().getEmail();
  var seeded = seedAdmin_(me);
  bumpCache_();

  Logger.log('✅ Setup selesai.');
  Logger.log('Spreadsheet: https://docs.google.com/spreadsheets/d/' + ssId);
  Logger.log('Folder Drive: https://drive.google.com/drive/folders/' + root.getId());
  Logger.log(seeded ? ('SUPER_ADMIN pertama: ' + me) : 'DATA_ADMIN sudah ada rekod — tiada admin baharu ditambah.');
  Logger.log('Seterusnya: jalankan showSharedSecret() dan salin nilai ke Netlify (GAS_SHARED_SECRET).');
}

/** Papar shared secret (hanya pemilik skrip boleh lihat log ini) */
function showSharedSecret() {
  Logger.log('GAS_SHARED_SECRET = ' + prop_(PROP.SECRET));
}

/** Tukar shared secret (kemas kini juga di Netlify selepas ini) */
function rotateSharedSecret() {
  setProp_(PROP.SECRET, newSecret_());
  showSharedSecret();
}

function newSecret_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

/** Ujian kendiri ringkas — jalankan dari editor dan lihat Execution log */
function runSelfTest() {
  var checks = [
    ['Spreadsheet', function () { return db_().getName(); }],
    ['Helaian', function () { return Object.keys(HEADERS).map(function (n) { sheet_(n); return n; }).length + ' helaian'; }],
    ['Folder Drive', function () { return Object.keys(folders_()).length + ' folder'; }],
    ['Shared secret', function () { return prop_(PROP.SECRET) ? 'ada' : 'TIADA'; }],
    ['getStatistics', function () { return JSON.stringify(getStatistics()); }],
    ['getHomeData', function () { var d = getHomeData(); return d.latest.length + ' karya terkini'; }],
    ['getFilters', function () { var f = getFilters(); return f.subjects.length + ' subjek, ' + f.classes.length + ' kelas'; }],
    ['Admin', function () { return readAll_(SHEETS.ADMIN).length + ' admin'; }]
  ];
  checks.forEach(function (c) {
    try { Logger.log('✅ ' + c[0] + ': ' + c[1]()); }
    catch (e) { Logger.log('❌ ' + c[0] + ': ' + e.message); }
  });
}
