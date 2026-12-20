/**
 * Subject.gs — Subjek, kategori & kelas (awam + pengurusan admin)
 */

function getSubjects() {
  return readAll_(SHEETS.SUBJEK).filter(function (s) { return s.STATUS === CONFIG.ACTIVE; })
    .map(function (s) { return { code: s.KOD_SUBJEK, name: s.NAMA_SUBJEK, icon: s.IKON }; });
}

function getCategories() {
  return readAll_(SHEETS.KATEGORI).filter(function (c) { return c.STATUS === CONFIG.ACTIVE; })
    .map(function (c) { return { id: c.ID_KATEGORI, name: c.NAMA_KATEGORI }; });
}

function getClasses() {
  return readAll_(SHEETS.KELAS).filter(function (c) { return c.STATUS === CONFIG.ACTIVE; })
    .map(function (c) { return { id: c.ID_KELAS, tahun: c.TAHUN, name: c.NAMA_KELAS }; })
    .sort(function (a, b) { return a.tahun === b.tahun ? a.name.localeCompare(b.name, undefined, { numeric: true }) : Number(a.tahun) - Number(b.tahun); });
}

/* ---------------- Pengurusan rujukan (generik) ---------------- */

function manageSubjects(p, admin) {
  return manageRef_({
    sheet: SHEETS.SUBJEK, idField: 'KOD_SUBJEK', label: 'Subjek',
    build: function (d, existing) {
      var code = existing ? existing.KOD_SUBJEK : String(d.KOD_SUBJEK || '').trim().toUpperCase();
      if (!/^[A-Z0-9]{2,10}$/.test(code)) throw new AppError('Kod subjek mesti 2–10 huruf besar/nombor (cth: MAT).');
      return {
        KOD_SUBJEK: code,
        NAMA_SUBJEK: str_(d.NAMA_SUBJEK, 'Nama subjek', { required: true, min: 2, max: 60 }),
        IKON: cleanText_(d.IKON, false, 8),
        STATUS: oneOf_(d.STATUS, [CONFIG.ACTIVE, CONFIG.INACTIVE], 'Status', CONFIG.ACTIVE)
      };
    },
    uniqueKey: function (o) { return o.KOD_SUBJEK + '|' + normalize_(o.NAMA_SUBJEK); },
    duplicate: function (o, list) { return list.some(function (x) { return x.KOD_SUBJEK === o.KOD_SUBJEK || normalize_(x.NAMA_SUBJEK) === normalize_(o.NAMA_SUBJEK); }); },
    usage: function (row) { return readAll_(SHEETS.KARYA).filter(function (k) { return k.KOD_SUBJEK === row.KOD_SUBJEK; }); },
    cascade: function (oldRow, newRow) {
      if (oldRow.NAMA_SUBJEK === newRow.NAMA_SUBJEK) return 0;
      var rows = readAll_(SHEETS.KARYA).filter(function (k) { return k.KOD_SUBJEK === oldRow.KOD_SUBJEK; });
      rows.forEach(function (k) { update_(SHEETS.KARYA, k, { SUBJEK: newRow.NAMA_SUBJEK }); });
      return rows.length;
    }
  }, p, admin);
}

function manageCategories(p, admin) {
  return manageRef_({
    sheet: SHEETS.KATEGORI, idField: 'ID_KATEGORI', label: 'Kategori', idPrefix: 'KAT',
    build: function (d) {
      return {
        NAMA_KATEGORI: str_(d.NAMA_KATEGORI, 'Nama kategori', { required: true, min: 2, max: 60 }),
        STATUS: oneOf_(d.STATUS, [CONFIG.ACTIVE, CONFIG.INACTIVE], 'Status', CONFIG.ACTIVE)
      };
    },
    duplicate: function (o, list) { return list.some(function (x) { return normalize_(x.NAMA_KATEGORI) === normalize_(o.NAMA_KATEGORI); }); },
    usage: function (row) { return readAll_(SHEETS.KARYA).filter(function (k) { return k.KATEGORI === row.NAMA_KATEGORI; }); },
    cascade: function (oldRow, newRow) {
      if (oldRow.NAMA_KATEGORI === newRow.NAMA_KATEGORI) return 0;
      var rows = readAll_(SHEETS.KARYA).filter(function (k) { return k.KATEGORI === oldRow.NAMA_KATEGORI; });
      rows.forEach(function (k) { update_(SHEETS.KARYA, k, { KATEGORI: newRow.NAMA_KATEGORI }); });
      return rows.length;
    }
  }, p, admin);
}

function manageClasses(p, admin) {
  return manageRef_({
    sheet: SHEETS.KELAS, idField: 'ID_KELAS', label: 'Kelas', idPrefix: 'KLS',
    build: function (d) {
      var t = String(d.TAHUN || '').trim();
      if (!/^[1-6]$/.test(t)) throw new AppError('Tahun mesti 1 hingga 6.');
      return {
        TAHUN: t,
        NAMA_KELAS: str_(d.NAMA_KELAS, 'Nama kelas', { required: true, min: 2, max: 40 }),
        STATUS: oneOf_(d.STATUS, [CONFIG.ACTIVE, CONFIG.INACTIVE], 'Status', CONFIG.ACTIVE)
      };
    },
    duplicate: function (o, list) { return list.some(function (x) { return x.TAHUN === o.TAHUN && normalize_(x.NAMA_KELAS) === normalize_(o.NAMA_KELAS); }); },
    usage: function (row) {
      return readAll_(SHEETS.MURID).filter(function (m) { return m.TAHUN === row.TAHUN && m.KELAS === row.NAMA_KELAS; });
    },
    cascade: function (oldRow, newRow) {
      if (oldRow.NAMA_KELAS === newRow.NAMA_KELAS && oldRow.TAHUN === newRow.TAHUN) return 0;
      var rows = readAll_(SHEETS.MURID).filter(function (m) { return m.TAHUN === oldRow.TAHUN && m.KELAS === oldRow.NAMA_KELAS; });
      rows.forEach(function (m) { update_(SHEETS.MURID, m, { TAHUN: newRow.TAHUN, KELAS: newRow.NAMA_KELAS }); });
      return rows.length;
    }
  }, p, admin);
}

/**
 * Operasi CRUD generik: op = list | create | update | delete
 * Padam hanya dibenarkan jika rekod tidak digunakan; jika digunakan, tukar STATUS kepada TIDAK AKTIF.
 */
function manageRef_(cfg, p, admin) {
  var op = String(p.op || 'list');
  if (op === 'list') return { items: readAll_(cfg.sheet).map(stripRow_) };

  return withLock_(function () {
    var list = readAll_(cfg.sheet);
    var id = String(p.id || '').trim();
    var existing = id ? list.filter(function (r) { return r[cfg.idField] === id; })[0] : null;

    if (op === 'create') {
      var obj = cfg.build(p.data || {}, null);
      if (cfg.duplicate(obj, list)) throw new AppError(cfg.label + ' ini sudah wujud.');
      if (!obj[cfg.idField]) obj[cfg.idField] = genId_(cfg.idPrefix);
      insert_(cfg.sheet, obj);
      logActivity_(admin.EMAIL, 'CREATE_' + cfg.sheet, obj[cfg.idField], cfg.label + ' ditambah');
      return { item: obj };
    }

    if (!existing) throw new AppError(cfg.label + ' tidak ditemui.', 404);

    if (op === 'update') {
      var upd = cfg.build(p.data || {}, existing);
      var others = list.filter(function (r) { return r[cfg.idField] !== id; });
      if (cfg.duplicate(upd, others)) throw new AppError(cfg.label + ' dengan maklumat ini sudah wujud.');
      var merged = update_(cfg.sheet, existing, upd);
      var cascaded = cfg.cascade ? cfg.cascade(existing, merged) : 0;
      logActivity_(admin.EMAIL, 'UPDATE_' + cfg.sheet, id, cfg.label + ' dikemas kini' + (cascaded ? ' (' + cascaded + ' rekod berkaitan dikemas kini)' : ''));
      return { item: stripRow_(merged), cascaded: cascaded };
    }

    if (op === 'delete') {
      var used = cfg.usage(existing);
      if (used.length) throw new AppError(cfg.label + ' masih digunakan oleh ' + used.length + ' rekod. Tukar status kepada TIDAK AKTIF.');
      deleteRow_(cfg.sheet, existing);
      logActivity_(admin.EMAIL, 'DELETE_' + cfg.sheet, id, cfg.label + ' dipadam');
      return { deleted: id };
    }

    throw new AppError('Operasi tidak sah.');
  });
}

function stripRow_(r) {
  var o = {};
  Object.keys(r).forEach(function (k) { if (k !== '_row') o[k] = r[k]; });
  return o;
}
