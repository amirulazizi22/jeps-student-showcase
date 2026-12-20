/**
 * Config.gs — Tetapan utama JEPS STUDENT SHOWCASE
 *
 * Nilai sulit (ID spreadsheet, ID folder, shared secret) TIDAK ditulis di sini.
 * Semuanya disimpan automatik dalam Script Properties oleh fungsi setup().
 */

const CONFIG = {
  APP_NAME: 'JEPS STUDENT SHOWCASE',
  DB_NAME: 'JEPS_SHOWCASE_DATABASE',
  ROOT_FOLDER_NAME: 'JEPS_STUDENT_SHOWCASE',
  TIMEZONE: 'Asia/Kuala_Lumpur',

  MAX_IMAGE_BYTES: 8 * 1024 * 1024,   // 8MB per imej
  MAX_THUMB_BYTES: 1024 * 1024,       // 1MB per thumbnail
  MAX_IMAGES: 5,                      // maksimum 5 imej per karya
  MAX_BODY_CHARS: 14 * 1024 * 1024,
  ALLOWED_MIME: ['image/jpeg', 'image/png', 'image/webp'],

  SIGNATURE_WINDOW_SEC: 300,          // tempoh sah tandatangan HMAC
  PUBLIC_CACHE_SEC: 120,              // cache respons awam
  ADMIN_CACHE_SEC: 60,                // cache semakan allowlist admin
  RATE: { PUBLIC_PER_MIN: 240, ADMIN_PER_MIN: 150, UPLOAD_PER_MIN: 30 },
  MAX_PAGE_SIZE: 48,
  ORPHAN_HOURS: 24,

  ROLE_LEVEL: { EDITOR: 1, ADMIN: 2, SUPER_ADMIN: 3 },
  STATUS: { DRAFT: 'DRAFT', PUBLISHED: 'PUBLISHED', ARCHIVED: 'ARCHIVED' },
  DISPLAY_MODES: ['PENUH', 'SINGKATAN', 'SEMBUNYI'],
  ACTIVE: 'AKTIF',
  INACTIVE: 'TIDAK AKTIF'
};

const SHEETS = {
  KARYA: 'DATA_KARYA',
  MURID: 'DATA_MURID',
  KELAS: 'DATA_KELAS',
  SUBJEK: 'DATA_SUBJEK',
  KATEGORI: 'DATA_KATEGORI',
  ADMIN: 'DATA_ADMIN',
  TETAPAN: 'DATA_TETAPAN',
  LOG: 'LOG_AKTIVITI'
};

const HEADERS = {};
HEADERS[SHEETS.KARYA] = [
  'ID_KARYA', 'TARIKH_UPLOAD', 'ID_MURID', 'NAMA_MURID', 'TAHUN', 'KELAS',
  'KOD_SUBJEK', 'SUBJEK', 'KATEGORI', 'TAJUK_KARYA', 'DESKRIPSI', 'OBJEKTIF',
  'KEMAHIRAN', 'TARIKH_KARYA', 'DRIVE_FILE_ID', 'GAMBAR_URL', 'THUMBNAIL_URL',
  'STATUS', 'FEATURED', 'PERSETUJUAN', 'CREATED_BY', 'UPDATED_AT'
];
HEADERS[SHEETS.MURID] = ['ID_MURID', 'NAMA_PENUH', 'TAHUN', 'KELAS', 'STATUS', 'STATUS_PAPARAN', 'PUBLIC_CONSENT'];
HEADERS[SHEETS.KELAS] = ['ID_KELAS', 'TAHUN', 'NAMA_KELAS', 'STATUS'];
HEADERS[SHEETS.SUBJEK] = ['KOD_SUBJEK', 'NAMA_SUBJEK', 'IKON', 'STATUS'];
HEADERS[SHEETS.KATEGORI] = ['ID_KATEGORI', 'NAMA_KATEGORI', 'STATUS'];
HEADERS[SHEETS.ADMIN] = ['EMAIL', 'NAMA_ADMIN', 'ROLE', 'STATUS'];
HEADERS[SHEETS.TETAPAN] = ['SETTING', 'VALUE'];
HEADERS[SHEETS.LOG] = ['TIMESTAMP', 'EMAIL_ADMIN', 'ACTION', 'RECORD_ID', 'DESCRIPTION'];

/** Kunci Script Properties */
const PROP = {
  SPREADSHEET_ID: 'SPREADSHEET_ID',
  ROOT_FOLDER_ID: 'ROOT_FOLDER_ID',
  FOLDER_IDS: 'FOLDER_IDS',
  SECRET: 'SHARED_SECRET',
  CACHE_VER: 'PUBLIC_CACHE_VER'
};

/** Struktur folder Google Drive */
const FOLDER_TREE = {
  PUBLISHED: '01_PUBLISHED',
  DRAFT: '02_DRAFT',
  THUMBNAILS: '03_THUMBNAILS',
  ARCHIVE: '04_ARCHIVE',
  ASSETS: '05_SCHOOL_ASSETS'
};
const PUBLISHED_SUBFOLDERS = ['PROJECTS', 'FOLIO', 'DRAWINGS', 'DIGITAL_ART', 'STEM', 'OTHERS'];

/** Peta nama kategori -> subfolder 01_PUBLISHED (ikut kata kunci) */
const CATEGORY_FOLDER_RULES = [
  { re: /projek|project/i, folder: 'PROJECTS' },
  { re: /folio/i, folder: 'FOLIO' },
  { re: /lukis|catan|drawing|paint/i, folder: 'DRAWINGS' },
  { re: /digital/i, folder: 'DIGITAL_ART' },
  { re: /stem|inovasi|model|invent|reka cipta/i, folder: 'STEM' }
];

/** Tetapan laman yang boleh dibaca oleh orang awam */
const PUBLIC_SETTING_KEYS = [
  'SITE_TITLE', 'TAGLINE', 'SUB_TAGLINE', 'INTRO', 'SCHOOL_NAME', 'SCHOOL_ADDRESS',
  'CONTACT_EMAIL', 'HERO_IMAGE_URL', 'ITEMS_PER_PAGE', 'FEATURED_COLLECTIONS'
];

const DEFAULT_SETTINGS = [
  ['SITE_TITLE', 'JEPS STUDENT SHOWCASE'],
  ['TAGLINE', 'Every Student Has a Story to Tell.'],
  ['SUB_TAGLINE', 'Showcasing Creativity, Celebrating Learning, Inspiring Excellence.'],
  ['INTRO', 'Galeri digital rasmi SK Jalan Empat yang meraikan hasil pembelajaran, kreativiti dan perkembangan setiap murid.'],
  ['SCHOOL_NAME', 'Sekolah Kebangsaan Jalan Empat'],
  ['SCHOOL_ADDRESS', 'Bandar Baru Bangi, Selangor'],
  ['CONTACT_EMAIL', ''],
  ['HERO_IMAGE_URL', ''],
  ['ITEMS_PER_PAGE', '12'],
  ['FEATURED_COLLECTIONS', 'Karya Pilihan,Projek Kreatif,Inovator Muda,STEM Showcase,Kreativiti Cemerlang,Seni Digital']
];

const DEFAULT_SUBJECTS = [
  ['BM', 'Bahasa Melayu', '📖'],
  ['BI', 'Bahasa Inggeris', '🔤'],
  ['MAT', 'Matematik', '➗'],
  ['SNS', 'Sains', '🔬'],
  ['SEJ', 'Sejarah', '🏛️'],
  ['PI', 'Pendidikan Islam', '🕌'],
  ['PSV', 'Pendidikan Seni Visual', '🎨'],
  ['RBT', 'Reka Bentuk dan Teknologi', '🛠️'],
  ['MUZ', 'Pendidikan Muzik', '🎵'],
  ['PJPK', 'PJPK', '⚽']
];

const DEFAULT_CATEGORIES = [
  'Projek', 'Folio', 'Lukisan & Catan', 'Seni Digital', 'STEM',
  'Model & Inovasi', 'Persembahan Multimedia', 'Lain-lain'
];

/** Kelas SK Jalan Empat: Tahun 1 = Cempaka 1–12, Tahun 2–6 = Cempaka 1–10 */
const DEFAULT_CLASS_COUNT = { 1: 12, 2: 10, 3: 10, 4: 10, 5: 10, 6: 10 };
const CLASS_PREFIX = 'Cempaka';
