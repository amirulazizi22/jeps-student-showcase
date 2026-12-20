/**
 * Audit.gs — Log aktiviti pentadbir
 */

function logActivity_(email, action, recordId, description) {
  try {
    sheet_(SHEETS.LOG).appendRow([
      now_(),
      safeCell_(String(email || 'system')),
      safeCell_(String(action || '')),
      safeCell_(String(recordId || '')),
      safeCell_(cleanText_(description, false, 500))
    ]);
    invalidate_(SHEETS.LOG);
  } catch (e) {
    console.warn('Gagal tulis log: ' + e);
  }
}

/** getActivityLogs — ADMIN. params: q, action, page, limit */
function getActivityLogs(p) {
  var q = normalize_(p.q);
  var act = String(p.action || '').toUpperCase();
  var list = readAll_(SHEETS.LOG).slice().reverse().filter(function (l) {
    if (act && l.ACTION !== act) return false;
    if (q && normalize_([l.EMAIL_ADMIN, l.ACTION, l.RECORD_ID, l.DESCRIPTION].join(' ')).indexOf(q) === -1) return false;
    return true;
  }).map(function (l) {
    return { timestamp: l.TIMESTAMP, email: l.EMAIL_ADMIN, action: l.ACTION, recordId: l.RECORD_ID, description: l.DESCRIPTION };
  });
  var actions = {};
  readAll_(SHEETS.LOG).forEach(function (l) { actions[l.ACTION] = true; });
  var res = paginate_(list, clampInt_(p.page, 1, 100000, 1), clampInt_(p.limit, 10, 100, 50));
  res.actions = Object.keys(actions).sort();
  return res;
}
