# 01 — Seni Bina Sistem & Skema Pangkalan Data
**JEPS STUDENT SHOWCASE** · SK Jalan Empat, Bandar Baru Bangi

## 1. Gambaran keseluruhan

```
 PELAWAT / IBU BAPA                      GURU / ADMIN
        │                                      │ Sign in with Google
        ▼                                      ▼
 ┌──────────────────────── NETLIFY (hosting) ────────────────────────┐
 │  Laman statik: index, gallery, artwork, portfolio, subject,       │
 │                featured, admin/*  (HTML + CSS + Vanilla JS)        │
 │                                                                    │
 │  /api/public  → netlify/functions/public-api.js  (GET, baca sahaja)│
 │  /api/admin   → netlify/functions/admin-api.js   (POST + sesi)     │
 │                 • sahkan Google ID token (tokeninfo)               │
 │                 • keluarkan token sesi HMAC (8 jam)                │
 │  Env: GAS_URL, GAS_SHARED_SECRET, SESSION_SECRET, GOOGLE_CLIENT_ID │
 └───────────────────────────────┬───────────────────────────────────┘
                                 │ POST bertandatangan HMAC-SHA256
                                 │ {payload, ts, sig}  (tamat 5 min, anti-replay)
                                 ▼
 ┌──────────────── GOOGLE APPS SCRIPT (Web App) ─────────────────────┐
 │  Code.gs (router) → Security.gs (sahkan tandatangan, allowlist,   │
 │  RBAC, had kadar) → Gallery / Student / Subject / Upload / Admin  │
 │  / Statistics / Audit                                              │
 └──────────────┬──────────────────────────────┬──────────────────────┘
                ▼                              ▼
   Google Sheets: JEPS_SHOWCASE_DATABASE   Google Drive: JEPS_STUDENT_SHOWCASE
   (8 helaian — peribadi)                  (folder peribadi; hanya fail karya
                                            PUBLISHED dikongsi individu)
```

### Kenapa reka bentuk ini selamat
| Risiko | Kawalan |
|---|---|
| Orang awam panggil Apps Script terus | Semua permintaan WAJIB bertandatangan HMAC. Secret hanya ada di Script Properties & Netlify env — tiada dalam frontend. |
| Pemalsuan identiti admin | Emel diambil dari Google ID token yang disahkan pelayan (aud = Client ID, iss, email_verified, exp). Frontend tidak boleh hantar emel/role sendiri. |
| Role dipalsukan dalam token | Apps Script menyemak semula DATA_ADMIN untuk **setiap** tindakan (cache 60s). Nyahaktif admin = akses ditarik serta-merta. |
| Data murid bocor | API awam hanya pulangkan rekod `PUBLISHED` + `PERSETUJUAN=YA` + `PUBLIC_CONSENT=YA`. Medan dalaman (emel admin, ID fail, persetujuan) tidak pernah dihantar. Carian guna nama paparan sahaja. |
| Imej draf terdedah | Imej disimpan peribadi dalam `02_DRAFT`. Hanya dikongsi "Anyone with link" bila diterbitkan; ditarik balik bila nyahterbit/arkib/persetujuan ditarik. Folder utama tidak pernah awam. |
| Fail berbahaya | Semakan jenis sebenar (magic bytes JPG/PNG/WEBP), had 8MB, maks 5 imej. Imej baharu mesti berada dalam `02_DRAFT` (dimuat naik melalui sistem). |
| Formula injection dalam Sheets | Nilai bermula `= + - @` diawali `'`. |
| XSS | Semua data di-escape di frontend; `< >` ditukar di backend; CSP ketat dalam `netlify.toml`. |
| Spam / brute force | Had kadar di Netlify (per IP/emel) & Apps Script (CacheService). |
| Jejak audit | Setiap log masuk, cubaan ditolak, cipta/sunting/terbit/padam direkod dalam `LOG_AKTIVITI`. |

## 2. Skema Google Sheets — `JEPS_SHOWCASE_DATABASE`

Semua lajur diformat **teks biasa** (elak Sheets tukar tarikh/nombor). Tarikh: `yyyy-MM-dd HH:mm:ss` (Asia/Kuala_Lumpur).

### DATA_KARYA
| Lajur | Keterangan |
|---|---|
| ID_KARYA | `KRY-yyMMdd-XXXXXX` (unik) |
| TARIKH_UPLOAD | masa rekod dicipta |
| ID_MURID / NAMA_MURID | rujukan DATA_MURID (nama dikemas kini jika murid dinamakan semula) |
| TAHUN / KELAS | *snapshot* semasa karya dicipta (sejarah kekal walaupun murid naik kelas) |
| KOD_SUBJEK / SUBJEK | rujukan DATA_SUBJEK |
| KATEGORI | nama dari DATA_KATEGORI (menentukan subfolder Drive) |
| TAJUK_KARYA, DESKRIPSI, OBJEKTIF, KEMAHIRAN | teks |
| TARIKH_KARYA | `yyyy-MM-dd`, tidak boleh masa hadapan |
| DRIVE_FILE_ID | `fullId:thumbId|fullId:thumbId` (1–5 imej, pertama = utama) |
| GAMBAR_URL / THUMBNAIL_URL | URL dijana (rujukan) |
| STATUS | `DRAFT` / `PUBLISHED` / `ARCHIVED` |
| FEATURED | `TIDAK` atau nama koleksi (cth. `Inovator Muda`) |
| PERSETUJUAN | `YA`/`TIDAK` — pengesahan guru bagi karya ini |
| CREATED_BY, UPDATED_AT | audit |

### DATA_MURID
`ID_MURID` (`MRD-…`), `NAMA_PENUH` (huruf besar), `TAHUN` (1–6), `KELAS`, `STATUS` (AKTIF/TIDAK AKTIF),
`STATUS_PAPARAN` (PENUH / SINGKATAN / SEMBUNYI), `PUBLIC_CONSENT` (YA/TIDAK).
Pendua = nama + tahun + kelas sama.

### DATA_KELAS
`ID_KELAS`, `TAHUN`, `NAMA_KELAS`, `STATUS` — diisi awal: Tahun 1 Cempaka 1–12, Tahun 2–6 Cempaka 1–10 (62 kelas).

### DATA_SUBJEK
`KOD_SUBJEK`, `NAMA_SUBJEK`, `IKON` (emoji), `STATUS` — awal: BM, BI, MAT, SNS, SEJ, PI, PSV, RBT, MUZ, PJPK.

### DATA_KATEGORI
`ID_KATEGORI`, `NAMA_KATEGORI`, `STATUS` — awal: Projek, Folio, Lukisan & Catan, Seni Digital, STEM, Model & Inovasi, Persembahan Multimedia, Lain-lain.

### DATA_ADMIN
`EMAIL`, `NAMA_ADMIN`, `ROLE` (SUPER_ADMIN / ADMIN / EDITOR), `STATUS`.

### DATA_TETAPAN
`SETTING`, `VALUE` — SITE_TITLE, TAGLINE, SUB_TAGLINE, INTRO, SCHOOL_NAME, SCHOOL_ADDRESS, CONTACT_EMAIL, HERO_IMAGE_URL, ITEMS_PER_PAGE, FEATURED_COLLECTIONS.

### LOG_AKTIVITI
`TIMESTAMP`, `EMAIL_ADMIN`, `ACTION`, `RECORD_ID`, `DESCRIPTION`.

## 3. Struktur Google Drive
```
JEPS_STUDENT_SHOWCASE/          (peribadi)
├── JEPS_SHOWCASE_DATABASE      (spreadsheet)
├── 01_PUBLISHED/  PROJECTS · FOLIO · DRAWINGS · DIGITAL_ART · STEM · OTHERS
├── 02_DRAFT/                   (muat naik baharu — peribadi)
├── 03_THUMBNAILS/              (640px)
├── 04_ARCHIVE/
└── 05_SCHOOL_ASSETS/           (logo / imej hero — pilihan)
```
Kategori → subfolder ikut kata kunci: projek→PROJECTS, folio→FOLIO, lukis/catan→DRAWINGS, digital→DIGITAL_ART, stem/inovasi/model→STEM, lain→OTHERS.

## 4. Peranan (RBAC)
| Tindakan | EDITOR | ADMIN | SUPER_ADMIN |
|---|:-:|:-:|:-:|
| Lihat dashboard, senarai karya & murid | ✓ | ✓ | ✓ |
| Muat naik imej, simpan/sunting **draf** | ✓ | ✓ | ✓ |
| Terbit / nyahterbit / arkib / pilihan / padam karya | | ✓ | ✓ |
| Urus murid, persetujuan, import CSV | | ✓ | ✓ |
| Urus kelas, subjek, kategori, tetapan laman, log | | ✓ | ✓ |
| Urus pentadbir | | | ✓ |

## 5. Senarai API
**Awam (GET `/api/public?action=…`)**: getHomeData, getPublicGallery, searchGallery, getGalleryDetail, getFeaturedWorks, getStatistics, getSubjects, getClasses, getCategories, getFilters, getStudentPortfolio, getPortfolioList, getSettings.

**Admin (POST `/api/admin`)**: login, getAdminDashboard, getFormOptions, getAdminArtworks, getAdminArtwork, createArtwork, updateArtwork, deleteArtwork, publishArtwork, unpublishArtwork, archiveArtwork, setFeatured, uploadImage, manageStudents (list/create/update/delete/bulkCreate/setConsent), manageClasses, manageSubjects, manageCategories, manageAdmins, getActivityLogs, getSettingsAdmin, updateSettings.

Format respons:
```json
{ "success": true,  "message": "Operation successful", "data": {} }
{ "success": false, "message": "Penerangan ralat",     "data": null }
```
