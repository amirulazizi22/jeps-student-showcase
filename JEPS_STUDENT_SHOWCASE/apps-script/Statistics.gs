/**
 * Statistics.gs — Statistik awam & admin (dikira terus dari Google Sheets)
 */

/** Statistik awam — hanya berdasarkan karya yang layak dipaparkan */
function getStatistics() {
  var items = publicData_().items;
  var students = {}, classes = {}, subjects = {};
  items.forEach(function (x) {
    students[x.k.ID_MURID] = 1;
    classes[x.k.TAHUN + '|' + x.k.KELAS] = 1;
    subjects[x.k.KOD_SUBJEK] = 1;
  });
  return {
    artworks: items.length,
    students: Object.keys(students).length,
    classes: Object.keys(classes).length,
    subjects: Object.keys(subjects).length
  };
}

/** Statistik penuh untuk dashboard admin */
function adminStats_() {
  var all = readAll_(SHEETS.KARYA);
  var s = { total: all.length, published: 0, draft: 0, archived: 0, featured: 0, students: 0, classes: 0, subjects: 0 };
  var students = {}, classes = {};
  all.forEach(function (k) {
    if (k.STATUS === CONFIG.STATUS.PUBLISHED) s.published++;
    else if (k.STATUS === CONFIG.STATUS.ARCHIVED) s.archived++;
    else s.draft++;
    if (k.FEATURED && k.FEATURED !== 'TIDAK') s.featured++;
    students[k.ID_MURID] = 1;
    classes[k.TAHUN + '|' + k.KELAS] = 1;
  });
  s.students = Object.keys(students).length;
  s.classes = Object.keys(classes).length;
  s.subjects = readAll_(SHEETS.SUBJEK).filter(function (x) { return x.STATUS === CONFIG.ACTIVE; }).length;
  s.totalStudents = readAll_(SHEETS.MURID).length;
  s.noConsent = readAll_(SHEETS.MURID).filter(function (m) { return !yes_(m.PUBLIC_CONSENT); }).length;
  return s;
}
