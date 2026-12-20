# 04 — Panduan Pentadbir (untuk guru)

Panel admin: `https://LAMAN-ANDA/admin/` · Log masuk dengan akaun Google yang didaftarkan.

## Peranan
- **EDITOR** — muat naik karya & simpan sebagai **Draf**. Admin akan semak dan terbit.
- **ADMIN** — terbit, nyahterbit, arkib, padam, karya pilihan, urus murid & persetujuan, kelas/subjek/kategori, tetapan laman, log.
- **SUPER_ADMIN** — semua di atas + tambah/buang pentadbir.

## 1. Sebelum mula: data murid & persetujuan
1. **Urus Murid → Import CSV** — tampal dari Excel/Google Sheets:
   ```
   NAMA,TAHUN,KELAS,PERSETUJUAN,PAPARAN
   AHMAD DANIAL BIN ROSLAN,4,Cempaka 2,YA,PENUH
   NUR AISYAH BINTI KAMAL,4,Cempaka 2,TIDAK,SINGKATAN
   ```
   Pendua (nama + kelas sama) dilangkau automatik.
2. **Persetujuan awam (PUBLIC_CONSENT)** — tetapkan **YA** hanya selepas menerima persetujuan bertulis ibu bapa/penjaga. Tanpa YA, karya murid **tidak boleh** diterbitkan.
3. **Status paparan nama**
   - PENUH → "AHMAD DANIAL BIN ROSLAN"
   - SINGKATAN → "AHMAD D. R." (disyorkan untuk privasi)
   - SEMBUNYI → "Murid Tahun 4" (tiada portfolio awam)

## 2. Tambah karya
**Tambah Karya** →
- **A. Murid**: taip nama/kelas untuk cari → pilih. ID, tahun & kelas diisi automatik. Amaran kuning = murid belum ada persetujuan.
- **B. Maklumat**: tajuk, subjek, kategori, tarikh, deskripsi (wajib); objektif & kemahiran (pilihan — pisahkan kemahiran dengan koma).
- **C. Imej**: 1–5 imej JPG/PNG/WEBP, maks 8MB. Klik **★ Utama** untuk tukar imej utama, **✕ Buang** untuk buang. Imej dimampatkan automatik.
- **D. Penerbitan**: Draf / Diterbitkan / Arkib, Karya Pilihan, dan tanda **pengesahan persetujuan** (wajib untuk terbit).
- **Simpan karya**. Laman awam dikemas kini dalam ~2 minit.

> Tip: ambil gambar karya dalam cahaya siang, latar belakang kosong, kamera selari dengan karya.

## 3. Urus karya
- Tapis ikut status/subjek/tahun atau cari tajuk/nama/ID.
- 🔒 pada thumbnail = imej masih peribadi (belum diterbitkan).
- **Terbit** — imej dikongsi kepada umum. **Nyahterbit** — kembali Draf & imej jadi peribadi.
- **★ Pilihan** — pilih koleksi (Karya Pilihan, Projek Kreatif, Inovator Muda, STEM Showcase, Kreativiti Cemerlang, Seni Digital).
- **Arkib** — sorok dari umum tanpa padam (cth. karya tahun lepas).
- **Padam** — kekal dari Sheets; imej ke Trash Drive (boleh dipulihkan 30 hari dari Drive).

## 4. Tarik balik persetujuan
Jika ibu bapa minta karya dibuang: **Urus Murid → Tarik persetujuan**. Semua karya murid itu **dinyahterbit automatik** dan imej dijadikan peribadi. Direkodkan dalam Log Aktiviti.

## 5. Tetapan & Rujukan (ADMIN)
- **Tetapan Laman** — tajuk, tagline, pengenalan, emel hubungan, imej hero (URL https; kosongkan untuk guna karya pilihan), bilangan karya/halaman, senarai koleksi pilihan.
- **Kelas / Subjek / Kategori** — tambah, sunting, nyahaktif. Rekod yang sedang digunakan tidak boleh dipadam — tukar ke TIDAK AKTIF. Menamakan semula akan mengemas kini rekod berkaitan.
- **Pentadbir** (SUPER_ADMIN) — tambah emel Google guru dan pilih peranan. Nyahaktif = akses ditarik serta-merta.

## 6. Awal tahun persekolahan (naik kelas)
Karya lama kekal dengan tahun/kelas asal (rekod sejarah). Untuk murid naik kelas: sunting murid → tukar Tahun & Kelas, atau import CSV baharu bagi murid Tahun 1. Murid yang telah tamat: tukar status TIDAK AKTIF (karya mereka kekal jika persetujuan masih YA).

## 7. Penyelesaian masalah
| Masalah | Tindakan |
|---|---|
| "Akaun tidak dibenarkan" | Minta SUPER_ADMIN tambah emel anda di Pentadbir. |
| "Sesi tamat" | Log masuk semula (sesi tamat selepas 8 jam atau bila tab ditutup). |
| "Google Drive tidak membenarkan fail dikongsi kepada umum" | Akaun Workspace menyekat perkongsian luar — hubungi pentadbir IT/domain. |
| Imej tidak muncul di laman awam | Pastikan karya **Diterbitkan**, murid **PUBLIC_CONSENT = YA**, tunggu 2 minit, muat semula. |
| "Terlalu banyak permintaan" | Tunggu 1 minit. |
| Muat naik lambat/tamat masa | Guna Wi-Fi; muat naik kurang imej setiap kali. |

## 8. Amalan baik privasi
- Jangan muat naik imej yang menunjukkan wajah murid dengan jelas tanpa persetujuan khusus.
- Elakkan nama penuh, IC, alamat atau maklumat peribadi dalam tajuk/deskripsi.
- Semak Log Aktiviti secara berkala.
- Tukar shared secret (`rotateSharedSecret` dalam Apps Script, kemudian kemas kini Netlify) jika disyaki bocor.
