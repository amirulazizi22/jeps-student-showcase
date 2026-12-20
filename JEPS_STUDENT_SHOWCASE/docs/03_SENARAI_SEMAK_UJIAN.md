# 03 — Senarai Semak Ujian

## Bahagian 1: Apa yang SUDAH diuji (sebelum diserahkan)
Kod backend `.gs` sebenar dijalankan dalam simulasi Apps Script (Sheets, Drive, Cache, Properties, Lock, zon waktu `Asia/Kuala_Lumpur`) melalui Netlify Functions sebenar, kemudian laman diuji dalam Google Chrome.

**86/86 ujian API lulus**, termasuk:
- Pangkalan data & folder dicipta automatik; 10 subjek, 8 kategori, 62 kelas diisi.
- Log masuk: emel luar allowlist ditolak (403); token Google palsu (401); token sesi diubah/dipalsukan (401).
- Apps Script: permintaan tanpa tandatangan, ulang-hantar (replay), tandatangan lama, dan "actor" bukan admin — semua ditolak.
- Murid: cipta, pendua ditolak, kelas tidak wujud ditolak, import pukal (masuk/pendua/ralat).
- Imej: fail bukan imej (magic bytes) & GIF ditolak; muat naik baharu kekal peribadi dalam `02_DRAFT`.
- Karya: terbit tanpa PUBLIC_CONSENT/persetujuan ditolak; pendua ditolak; ID imej rekaan ditolak; tarikh masa hadapan ditolak; tajuk `=HYPERLINK(...)` disimpan selamat.
- Fail diterbitkan dipindah ke subfolder kategori yang betul dan dikongsi; draf kekal peribadi.
- API awam: hanya karya layak; SEMBUNYI → "Murid Tahun 2"; SINGKATAN → "NUR A. K."; tiada medan dalaman/emel bocor; carian tidak bocorkan nama tersembunyi; semua penapis, susunan, paginasi, butiran, portfolio, koleksi pilihan.
- RBAC: EDITOR tidak boleh terbit/padam/urus murid/urus admin; boleh simpan draf; SUPER_ADMIN tidak boleh turunkan diri sendiri; admin dinyahaktif hilang akses serta-merta.
- Tarik balik persetujuan: karya dinyahterbit automatik, imej & thumbnail jadi peribadi.
- Arkib, pilihan, padam (fail ke Trash), buang imej semasa sunting, cascade nama kategori, tetapan (URL bukan https ditolak), log aktiviti, cache dibatalkan selepas tulis.

**Pelayar (Chrome, desktop 1440px & mudah alih 390px):** semua halaman awam & admin dimuat tanpa ralat konsol; penapis galeri + URL boleh kongsi; aliran penuh **Tambah Karya melalui UI** (pilih murid → isi → 2 imej → terbit) berjaya dan karya terus muncul di galeri awam.

**Pepijat dijumpai & dibaiki semasa ujian:** semakan tarikh gagal dalam zon UTC+8; had kadar muat naik berkongsi kaunter; kotak muat naik bertindih; jadual admin melimpah.

## Bahagian 2: Ujian WAJIB selepas deploy (tidak boleh dibuat tanpa akaun cikgu)
Tandakan ✅ satu per satu:

### Backend
- [ ] `runSelfTest` dalam Apps Script — semua ✅
- [ ] Buka `GAS_URL` dalam pelayar → JSON `"JEPS API aktif"`
- [ ] Spreadsheet `JEPS_SHOWCASE_DATABASE` ada 8 helaian dengan header navy

### Integrasi
- [ ] `https://LAMAN/api/public?action=getStatistics` → `"success":true`
- [ ] `https://LAMAN/api/admin` (GET) → `clientId` dipaparkan
- [ ] Laman utama memaparkan statistik 0 (tiada ralat)

### Log masuk
- [ ] Log masuk dengan akaun SUPER_ADMIN → Dashboard
- [ ] Log masuk dengan akaun Google lain (bukan admin) → mesej "tidak dibenarkan"
- [ ] Tambah EDITOR → log masuk dalam tetingkap Incognito → menu Tetapan/Log tiada; butang Terbit tiada
- [ ] Log keluar → tidak boleh buka `admin/dashboard.html` terus

### Aliran karya
- [ ] Tambah murid dengan PUBLIC_CONSENT = TIDAK → cuba terbit karya → ditolak
- [ ] Tukar ke YA → terbit → muncul di Galeri, Laman Utama, Subjek, Portfolio
- [ ] Imej muncul di laman awam (jika tidak: semak dasar perkongsian Workspace — lihat Panduan Pemasangan)
- [ ] Buka URL imej draf dalam Incognito → **tidak boleh** diakses
- [ ] Muat naik imej 7–8MB dari telefon → berjaya (dimampatkan automatik)
- [ ] Cuba fail .pdf / .gif / >8MB → ditolak dengan mesej jelas
- [ ] Tetapkan Karya Pilihan → muncul di halaman Karya Pilihan
- [ ] Tarik balik persetujuan murid → karya hilang dari laman awam dalam ~2 minit
- [ ] Padam karya → fail masuk Trash Drive; rekod hilang dari Sheets
- [ ] LOG_AKTIVITI merekod semua tindakan di atas

### Paparan & kebolehcapaian
- [ ] Telefon (Android & iPhone): menu, galeri 2 lajur, butiran karya, borang muat naik
- [ ] Tablet: susun atur 3 lajur
- [ ] Navigasi papan kekunci: Tab melalui menu & kad; Esc tutup menu/lightbox
- [ ] Internet putus → mesej "Tidak dapat menghubungi pelayan" + butang Cuba lagi
