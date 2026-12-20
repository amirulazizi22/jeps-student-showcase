/**
 * Gallery.gs — API galeri awam
 *
 * PERATURAN PRIVASI: rekod hanya dipaparkan jika
 *   STATUS = PUBLISHED  &&  PERSETUJUAN (karya) = YA  &&  PUBLIC_CONSENT (murid) = YA
 * Nama murid dipaparkan ikut STATUS_PAPARAN (PENUH / SINGKATAN / SEMBUNYI).
 */

function isPublic_(k, s) {
  return k.STATUS === CONFIG.STATUS.PUBLISHED && yes_(k.PERSETUJUAN) && !!s && yes_(s.PUBLIC_CONSENT) && parseImages_(k.DRIVE_FILE_ID).length > 0;
}

/** Data awam yang sudah ditapis (memo per execution) */
function publicData_() {
  if (__memo.publicData) return __memo.publicData;
  var students = indexBy_(readAll_(SHEETS.MURID), 'ID_MURID');
  var subjects = indexBy_(readAll_(SHEETS.SUBJEK), 'KOD_SUBJEK');
  var items = readAll_(SHEETS.KARYA)
    .filter(function (k) { return isPublic_(k, students[k.ID_MURID]); })
    .map(function (k) { return { k: k, s: students[k.ID_MURID] }; });
  items.sort(function (a, b) { return a.k.TARIKH_UPLOAD < b.k.TARIKH_UPLOAD ? 1 : a.k.TARIKH_UPLOAD > b.k.TARIKH_UPLOAD ? -1 : 0; });
  __memo.publicData = { students: students, subjects: subjects, items: items };
  return __memo.publicData;
}

function imageSet_(k) {
  return parseImages_(k.DRIVE_FILE_ID).map(function (i) {
    var t = i.t || i.f;
    return { src: imgUrl_(i.f, 1600), thumb: imgUrl_(t, 640), fallback: imgFallback_(i.f, 1600), thumbFallback: imgFallback_(t, 640) };
  });
}

function featuredLabel_(v) {
  v = String(v || '').trim();
  return (!v || v.toUpperCase() === 'TIDAK') ? '' : (v.toUpperCase() === 'YA' ? 'Karya Pilihan' : v);
}

function card_(x) {
  var k = x.k, s = x.s;
  var subj = publicData_().subjects[k.KOD_SUBJEK] || {};
  var imgs = imageSet_(k);
  var hidden = String(s.STATUS_PAPARAN).toUpperCase() === 'SEMBUNYI';
  return {
    id: k.ID_KARYA,
    title: k.TAJUK_KARYA,
    student: displayName_(s),
    studentId: hidden ? '' : s.ID_MURID,
    tahun: k.TAHUN,
    kelas: k.KELAS,
    subject: k.SUBJEK,
    subjectCode: k.KOD_SUBJEK,
    icon: subj.IKON || '',
    category: k.KATEGORI,
    uploaded: datePart_(k.TARIKH_UPLOAD),
    created: datePart_(k.TARIKH_KARYA),
    featured: featuredLabel_(k.FEATURED),
    thumb: imgs[0] ? imgs[0].thumb : '',
    thumbFallback: imgs[0] ? imgs[0].thumbFallback : '',
    imageCount: imgs.length
  };
}

function applyFilters_(items, p) {
  var q = normalize_(p.q);
  var student = normalize_(p.student);
  var tahun = String(p.tahun || '').trim();
  var kelas = normalize_(p.kelas);
  var subjek = String(p.subjek || '').trim().toUpperCase();
  var kategori = normalize_(p.kategori);
  var from = isDate_(p.from) ? p.from : '';
  var to = isDate_(p.to) ? p.to : '';
  var featuredOnly = String(p.featured || '') === '1';
  var name = {};

  return items.filter(function (x) {
    var k = x.k;
    if (tahun && k.TAHUN !== tahun) return false;
    if (kelas && normalize_(k.KELAS) !== kelas) return false;
    if (subjek && k.KOD_SUBJEK.toUpperCase() !== subjek) return false;
    if (kategori && normalize_(k.KATEGORI) !== kategori) return false;
    var up = datePart_(k.TARIKH_UPLOAD);
    if (from && up < from) return false;
    if (to && up > to) return false;
    if (featuredOnly && !featuredLabel_(k.FEATURED)) return false;
    // Carian nama guna NAMA PAPARAN sahaja — nama penuh tersembunyi tidak bocor melalui carian
    var dn = name[k.ID_MURID] || (name[k.ID_MURID] = normalize_(displayName_(x.s)));
    if (student && dn.indexOf(student) === -1) return false;
    if (q && normalize_(k.TAJUK_KARYA).indexOf(q) === -1 && dn.indexOf(q) === -1) return false;
    return true;
  });
}

/** getPublicGallery — params: q, student, tahun, kelas, subjek, kategori, from, to, sort, page, limit */
function getPublicGallery(p) {
  var list = applyFilters_(publicData_().items, p);
  if (String(p.sort || '').toLowerCase() === 'oldest') list = list.slice().reverse();
  var defLimit = clampInt_(settingsMap_().ITEMS_PER_PAGE, 6, CONFIG.MAX_PAGE_SIZE, 12);
  var res = paginate_(list, clampInt_(p.page, 1, 100000, 1), clampInt_(p.limit, 1, CONFIG.MAX_PAGE_SIZE, defLimit));
  res.items = res.items.map(card_);
  return res;
}

/** searchGallery — sama seperti getPublicGallery tetapi kata kunci wajib */
function searchGallery(p) {
  if (!cleanText_(p.q) && !cleanText_(p.student)) throw new AppError('Sila masukkan kata kunci carian.');
  return getPublicGallery(p);
}

/** getGalleryDetail — params: id */
function getGalleryDetail(p) {
  var id = String(p.id || '').trim();
  var data = publicData_();
  var x = data.items.filter(function (i) { return i.k.ID_KARYA === id; })[0];
  if (!x) throw new AppError('Karya tidak ditemui atau belum diterbitkan.', 404);
  var k = x.k;
  var detail = card_(x);
  detail.images = imageSet_(k);
  detail.description = k.DESKRIPSI;
  detail.objectives = k.OBJEKTIF;
  detail.skills = k.KEMAHIRAN;

  var related = data.items.filter(function (i) { return i.k.ID_KARYA !== id; }).map(function (i) {
    var score = (i.k.ID_MURID === k.ID_MURID ? 3 : 0) + (i.k.KOD_SUBJEK === k.KOD_SUBJEK ? 2 : 0) + (i.k.KATEGORI === k.KATEGORI ? 1 : 0);
    return { i: i, score: score };
  }).filter(function (r) { return r.score > 0; })
    .sort(function (a, b) { return b.score - a.score; })
    .slice(0, 6).map(function (r) { return card_(r.i); });
  detail.related = related;
  return detail;
}

function collections_() {
  return String(settingsMap_().FEATURED_COLLECTIONS || 'Karya Pilihan').split(',')
    .map(function (s) { return cleanText_(s, false, 60); }).filter(String);
}

/** getFeaturedWorks — params: collection, limit */
function getFeaturedWorks(p) {
  var items = publicData_().items.filter(function (x) { return featuredLabel_(x.k.FEATURED); });
  var wanted = cleanText_(p.collection);
  if (wanted) items = items.filter(function (x) { return featuredLabel_(x.k.FEATURED) === wanted; });
  var limit = clampInt_(p.limit, 1, 200, 100);
  var cards = items.slice(0, limit).map(card_);
  var groups = collections_().map(function (name) {
    return { name: name, items: cards.filter(function (c) { return c.featured === name; }) };
  });
  var known = collections_();
  var others = cards.filter(function (c) { return known.indexOf(c.featured) === -1; });
  if (others.length) groups.push({ name: 'Lain-lain Pilihan', items: others });
  return { items: cards, collections: groups.filter(function (g) { return g.items.length; }) };
}

/** getHomeData — satu panggilan untuk seluruh laman utama */
function getHomeData() {
  var data = publicData_();
  var subjCount = {}, catCount = {}, yearCount = {}, classCount = {};
  data.items.forEach(function (x) {
    subjCount[x.k.KOD_SUBJEK] = (subjCount[x.k.KOD_SUBJEK] || 0) + 1;
    catCount[x.k.KATEGORI] = (catCount[x.k.KATEGORI] || 0) + 1;
    yearCount[x.k.TAHUN] = (yearCount[x.k.TAHUN] || 0) + 1;
    var ck = x.k.TAHUN + '|' + x.k.KELAS;
    classCount[ck] = (classCount[ck] || 0) + 1;
  });
  var featured = data.items.filter(function (x) { return featuredLabel_(x.k.FEATURED); }).slice(0, 8).map(card_);
  var heroCandidate = featured[0] || (data.items[0] ? card_(data.items[0]) : null);
  var heroImg = '';
  if (heroCandidate) {
    var hx = data.items.filter(function (x) { return x.k.ID_KARYA === heroCandidate.id; })[0];
    heroImg = imageSet_(hx.k)[0].src;
  }
  var years = [];
  for (var t = 1; t <= 6; t++) {
    var classes = Object.keys(classCount).filter(function (c) { return c.split('|')[0] === String(t); })
      .map(function (c) { return { kelas: c.split('|')[1], count: classCount[c] }; })
      .sort(function (a, b) { return a.kelas.localeCompare(b.kelas, undefined, { numeric: true }); });
    years.push({ tahun: String(t), count: yearCount[String(t)] || 0, classes: classes });
  }
  return {
    settings: getSettings(),
    stats: getStatistics(),
    featured: featured,
    latest: data.items.slice(0, 8).map(card_),
    heroImage: heroImg,
    subjects: getSubjects().map(function (s) { s.count = subjCount[s.code] || 0; return s; }),
    categories: getCategories().map(function (c) { c.count = catCount[c.name] || 0; return c; }),
    years: years
  };
}

/** getFilters — pilihan untuk penapis galeri */
function getFilters() {
  return { subjects: getSubjects(), categories: getCategories(), classes: getClasses(), years: ['1', '2', '3', '4', '5', '6'] };
}

/** getPortfolioList — params: q, tahun, page, limit */
function getPortfolioList(p) {
  var data = publicData_();
  var map = {};
  data.items.forEach(function (x) {
    if (String(x.s.STATUS_PAPARAN).toUpperCase() === 'SEMBUNYI') return;
    var id = x.s.ID_MURID;
    if (!map[id]) map[id] = { id: id, name: displayName_(x.s), tahun: x.s.TAHUN, kelas: x.s.KELAS, count: 0, cover: card_(x).thumb, coverFallback: card_(x).thumbFallback };
    map[id].count++;
  });
  var q = normalize_(p.q), tahun = String(p.tahun || '');
  var list = Object.keys(map).map(function (k) { return map[k]; }).filter(function (s) {
    if (tahun && s.tahun !== tahun) return false;
    if (q && normalize_(s.name).indexOf(q) === -1) return false;
    return true;
  }).sort(function (a, b) { return a.name.localeCompare(b.name); });
  return paginate_(list, clampInt_(p.page, 1, 100000, 1), clampInt_(p.limit, 1, 60, 24));
}

/** getStudentPortfolio — params: id */
function getStudentPortfolio(p) {
  var id = String(p.id || '').trim();
  var data = publicData_();
  var s = data.students[id];
  if (!s || !yes_(s.PUBLIC_CONSENT) || String(s.STATUS_PAPARAN).toUpperCase() === 'SEMBUNYI') {
    throw new AppError('Portfolio tidak ditemui.', 404);
  }
  var mine = data.items.filter(function (x) { return x.k.ID_MURID === id; });
  if (!mine.length) throw new AppError('Portfolio tidak ditemui.', 404);
  mine = mine.slice().sort(function (a, b) {
    var da = a.k.TARIKH_KARYA || a.k.TARIKH_UPLOAD, dbb = b.k.TARIKH_KARYA || b.k.TARIKH_UPLOAD;
    return da < dbb ? -1 : da > dbb ? 1 : 0;
  });
  var cards = mine.map(card_);
  var subjects = {};
  cards.forEach(function (c) { subjects[c.subject] = (subjects[c.subject] || 0) + 1; });
  var timeline = {};
  cards.forEach(function (c) {
    var ym = (c.created || c.uploaded).slice(0, 7);
    (timeline[ym] = timeline[ym] || []).push(c);
  });
  return {
    student: { id: s.ID_MURID, name: displayName_(s), tahun: s.TAHUN, kelas: s.KELAS },
    total: cards.length,
    subjects: Object.keys(subjects).map(function (n) { return { name: n, count: subjects[n] }; }),
    items: cards,
    timeline: Object.keys(timeline).sort().map(function (ym) { return { period: ym, items: timeline[ym] }; })
  };
}
