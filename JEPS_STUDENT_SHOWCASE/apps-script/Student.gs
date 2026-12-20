/**
 * Student.gs — Pengurusan murid & persetujuan awam
 * manageStudents: op = list | create | update | delete | bulkCreate | setConsent
 *   list = EDITOR ke atas; operasi tulis = ADMIN ke atas.
 */

function manageStudents(p, admin) {
  var op = String(p.op || 'list');
  if (op === 'list') return listStudents_(p);
  assertRole_(admin, 'ADMIN');

  return withLock_(function () {
    switch (op) {
      case 'create': return createStudent_(p.data || {}, admin);
      case 'update': return updateStudent_(String(p.id || ''), p.data || {}, admin);
      case 'delete': return deleteStudent_(String(p.id || ''), admin);
      case 'bulkCreate': return bulkCreateStudents_(p.rows, admin);
      case 'setConsent': return setConsent_(String(p.id || ''), p.value, admin);
      default: throw new AppError('Operasi tidak sah.');
    }
  });
}

function listStudents_(p) {
  var q = normalize_(p.q), tahun = String(p.tahun || ''), kelas = String(p.kelas || ''), consent = String(p.consent || '').toUpperCase();
  var counts = {};
  readAll_(SHEETS.KARYA).forEach(function (k) { counts[k.ID_MURID] = (counts[k.ID_MURID] || 0) + 1; });
  var list = readAll_(SHEETS.MURID).filter(function (m) {
    if (tahun && m.TAHUN !== tahun) return false;
    if (kelas && m.KELAS !== kelas) return false;
    if (consent && (yes_(m.PUBLIC_CONSENT) ? 'YA' : 'TIDAK') !== consent) return false;
    if (q && normalize_(m.NAMA_PENUH + ' ' + m.ID_MURID).indexOf(q) === -1) return false;
    return true;
  }).sort(function (a, b) {
    return a.TAHUN === b.TAHUN ? (a.KELAS === b.KELAS ? a.NAMA_PENUH.localeCompare(b.NAMA_PENUH) : a.KELAS.localeCompare(b.KELAS, undefined, { numeric: true })) : Number(a.TAHUN) - Number(b.TAHUN);
  }).map(function (m) { var o = stripRow_(m); o.KARYA = counts[m.ID_MURID] || 0; return o; });
  return paginate_(list, clampInt_(p.page, 1, 100000, 1), clampInt_(p.limit, 1, 500, 50));
}

function validateStudent_(d, existing) {
  var obj = {
    NAMA_PENUH: str_(d.NAMA_PENUH, 'Nama penuh', { required: true, min: 3, max: 120 }).toUpperCase(),
    TAHUN: String(d.TAHUN || '').trim(),
    KELAS: str_(d.KELAS, 'Kelas', { required: true, max: 40 }),
    STATUS: oneOf_(d.STATUS, [CONFIG.ACTIVE, CONFIG.INACTIVE], 'Status', existing ? existing.STATUS || CONFIG.ACTIVE : CONFIG.ACTIVE),
    STATUS_PAPARAN: oneOf_(d.STATUS_PAPARAN, CONFIG.DISPLAY_MODES, 'Status paparan', existing ? existing.STATUS_PAPARAN || 'PENUH' : 'PENUH'),
    PUBLIC_CONSENT: oneOf_(d.PUBLIC_CONSENT, ['YA', 'TIDAK'], 'Persetujuan awam', existing ? (yes_(existing.PUBLIC_CONSENT) ? 'YA' : 'TIDAK') : 'TIDAK')
  };
  if (!/^[1-6]$/.test(obj.TAHUN)) throw new AppError('Tahun mesti 1 hingga 6.');
  var cls = readAll_(SHEETS.KELAS).filter(function (c) { return c.TAHUN === obj.TAHUN && normalize_(c.NAMA_KELAS) === normalize_(obj.KELAS); })[0];
  if (!cls) throw new AppError('Kelas "' + obj.KELAS + '" tiada untuk Tahun ' + obj.TAHUN + '. Tambah kelas dahulu.');
  obj.KELAS = cls.NAMA_KELAS;
  return obj;
}

function isDuplicateStudent_(obj, list, excludeId) {
  return list.some(function (m) {
    return m.ID_MURID !== excludeId && normalize_(m.NAMA_PENUH) === normalize_(obj.NAMA_PENUH) && m.TAHUN === obj.TAHUN && m.KELAS === obj.KELAS;
  });
}

function createStudent_(d, admin) {
  var obj = validateStudent_(d, null);
  if (isDuplicateStudent_(obj, readAll_(SHEETS.MURID), '')) throw new AppError('Murid dengan nama dan kelas yang sama sudah wujud.');
  obj.ID_MURID = genId_('MRD');
  insert_(SHEETS.MURID, obj);
  logActivity_(admin.EMAIL, 'CREATE_STUDENT', obj.ID_MURID, obj.NAMA_PENUH + ' (' + obj.TAHUN + ' ' + obj.KELAS + ')');
  return { item: obj };
}

function findStudent_(id) {
  var s = readAll_(SHEETS.MURID).filter(function (m) { return m.ID_MURID === id; })[0];
  if (!s) throw new AppError('Murid tidak ditemui.', 404);
  return s;
}

function updateStudent_(id, d, admin) {
  var s = findStudent_(id);
  var obj = validateStudent_(d, s);
  if (isDuplicateStudent_(obj, readAll_(SHEETS.MURID), id)) throw new AppError('Murid dengan nama dan kelas yang sama sudah wujud.');
  var withdrew = 0;
  var merged = update_(SHEETS.MURID, s, obj);
  if (yes_(s.PUBLIC_CONSENT) && !yes_(obj.PUBLIC_CONSENT)) withdrew = withdrawConsent_(merged, admin);
  if (s.NAMA_PENUH !== obj.NAMA_PENUH) {
    readAll_(SHEETS.KARYA).filter(function (k) { return k.ID_MURID === id; })
      .forEach(function (k) { update_(SHEETS.KARYA, k, { NAMA_MURID: obj.NAMA_PENUH }); });
  }
  logActivity_(admin.EMAIL, 'UPDATE_STUDENT', id, obj.NAMA_PENUH + (withdrew ? ' — persetujuan ditarik, ' + withdrew + ' karya dinyahterbit' : ''));
  return { item: stripRow_(merged), unpublished: withdrew };
}

function deleteStudent_(id, admin) {
  var s = findStudent_(id);
  var used = readAll_(SHEETS.KARYA).filter(function (k) { return k.ID_MURID === id; }).length;
  if (used) throw new AppError('Murid ini mempunyai ' + used + ' karya. Padam/arkib karya dahulu atau tukar status kepada TIDAK AKTIF.');
  deleteRow_(SHEETS.MURID, s);
  logActivity_(admin.EMAIL, 'DELETE_STUDENT', id, s.NAMA_PENUH);
  return { deleted: id };
}

/** Import pukal — rows: [{NAMA_PENUH, TAHUN, KELAS, PUBLIC_CONSENT, STATUS_PAPARAN}] (maks 500) */
function bulkCreateStudents_(rows, admin) {
  if (!Array.isArray(rows) || !rows.length) throw new AppError('Tiada data untuk diimport.');
  if (rows.length > 500) throw new AppError('Maksimum 500 murid setiap import.');
  var existing = readAll_(SHEETS.MURID).slice();
  var toInsert = [], errors = [], skipped = 0;
  rows.forEach(function (r, i) {
    try {
      var obj = validateStudent_(r || {}, null);
      if (isDuplicateStudent_(obj, existing.concat(toInsert), '')) { skipped++; return; }
      obj.ID_MURID = genId_('MRD');
      toInsert.push(obj);
    } catch (e) {
      errors.push({ row: i + 1, message: e.message });
    }
  });
  insert_(SHEETS.MURID, toInsert);
  logActivity_(admin.EMAIL, 'IMPORT_STUDENTS', '', toInsert.length + ' murid diimport, ' + skipped + ' pendua dilangkau, ' + errors.length + ' ralat');
  return { inserted: toInsert.length, skipped: skipped, errors: errors.slice(0, 50) };
}

/** Tukar persetujuan awam. TIDAK = tarik balik & nyahterbit semua karya murid. */
function setConsent_(id, value, admin) {
  var s = findStudent_(id);
  var v = oneOf_(value, ['YA', 'TIDAK'], 'Persetujuan');
  var merged = update_(SHEETS.MURID, s, { PUBLIC_CONSENT: v });
  var n = 0;
  if (v === 'TIDAK') n = withdrawConsent_(merged, admin);
  logActivity_(admin.EMAIL, v === 'YA' ? 'CONSENT_GRANTED' : 'CONSENT_WITHDRAWN', id, s.NAMA_PENUH + (n ? ' — ' + n + ' karya dinyahterbit' : ''));
  return { id: id, PUBLIC_CONSENT: v, unpublished: n };
}

/** Nyahterbit semua karya murid & jadikan fail Drive peribadi */
function withdrawConsent_(student, admin) {
  var rows = readAll_(SHEETS.KARYA).filter(function (k) { return k.ID_MURID === student.ID_MURID && k.STATUS === CONFIG.STATUS.PUBLISHED; });
  rows.forEach(function (k) {
    var changes = { STATUS: CONFIG.STATUS.DRAFT, PERSETUJUAN: 'TIDAK', FEATURED: 'TIDAK', UPDATED_AT: now_() };
    var next = Object.assign({}, k, changes);
    applyVisibility_(next, student, true);
    update_(SHEETS.KARYA, k, changes);
    logActivity_(admin.EMAIL, 'UNPUBLISH_ARTWORK', k.ID_KARYA, 'Auto: persetujuan murid ditarik balik');
  });
  return rows.length;
}
