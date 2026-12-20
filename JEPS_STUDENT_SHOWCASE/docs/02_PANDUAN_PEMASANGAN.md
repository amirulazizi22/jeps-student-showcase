# 02 — Panduan Pemasangan & Deployment
Anggaran masa: 45–60 minit. Ikut turutan.

## Apa yang cikgu perlu sediakan
| Perkara | Dari mana | Digunakan untuk |
|---|---|---|
| **Akaun Google** pemilik sistem (disyorkan akaun Gmail/Workspace sekolah yang kekal, bukan akaun peribadi) | — | Pemilik Apps Script, Sheets & Drive. Akaun ini jadi SUPER_ADMIN pertama. |
| **URL Web App Apps Script** (`https://script.google.com/macros/s/…/exec`) | Langkah A5 | `GAS_URL` |
| **Shared secret** | Langkah A6 (`showSharedSecret`) | `GAS_SHARED_SECRET` |
| **Google OAuth Client ID** (`….apps.googleusercontent.com`) | Langkah B | `GOOGLE_CLIENT_ID` |
| **SESSION_SECRET** — rentetan rawak ≥ 32 aksara (cikgu jana sendiri) | Langkah C2 | Tandatangan sesi admin |
| **Akaun Netlify** (percuma) + akaun GitHub (pilihan) | netlify.com | Hosting |

> ⚠️ Akaun Google Workspace MOE/sekolah: pentadbir domain kadang-kadang **menyekat perkongsian "Anyone with the link"**. Jika berlaku, sistem akan papar mesej jelas semasa terbit. Penyelesaian: minta pentadbir domain benarkan perkongsian luar untuk akaun ini, atau gunakan akaun Gmail khas sekolah.

---

## A. Backend: Google Apps Script

**A1.** Buka <https://script.google.com> → **New project**. Namakan: `JEPS Showcase Backend`.

**A2.** Cipta 12 fail skrip (ikon **+** → *Script*) dan tampal kandungan dari folder `apps-script/`:
`Code.gs, Config.gs, Database.gs, Gallery.gs, Student.gs, Subject.gs, Upload.gs, Admin.gs, Security.gs, Statistics.gs, Audit.gs, Utils.gs`
(Padam kandungan asal `Code.gs` dahulu.)

**A3.** Manifest: ⚙️ *Project Settings* → tandakan **Show "appsscript.json" manifest file** → buka `appsscript.json` → tampal kandungan dari `apps-script/appsscript.json`. Pastikan Time zone = `Asia/Kuala_Lumpur`.

**A4.** Pilih fungsi **`setup`** di bar atas → **Run** → benarkan kebenaran (Advanced → Go to project → Allow).
Lihat *Execution log*: pautan spreadsheet & folder Drive dipaparkan. Ini akan:
- cipta folder `JEPS_STUDENT_SHOWCASE` + semua subfolder,
- cipta spreadsheet `JEPS_SHOWCASE_DATABASE` + 8 helaian + header,
- isi subjek, kategori, 62 kelas & tetapan awal,
- jadikan akaun cikgu **SUPER_ADMIN**,
- jana shared secret.

> `setup()` selamat dijalankan semula — ia tidak memadam data.

**A5.** **Deploy → New deployment** → ⚙️ *Select type*: **Web app**
- Description: `JEPS API v1`
- Execute as: **Me**
- Who has access: **Anyone**
→ **Deploy** → salin **Web app URL** (berakhir `/exec`). Ini `GAS_URL`.

> "Anyone" diperlukan supaya Netlify boleh memanggil; keselamatan dijamin oleh tandatangan HMAC — permintaan tanpa tandatangan sah ditolak.
> Setiap kali kod `.gs` diubah: **Deploy → Manage deployments → ✏️ → Version: New version → Deploy** (URL kekal sama).

**A6.** Pilih fungsi **`showSharedSecret`** → Run → salin nilai dari log. Ini `GAS_SHARED_SECRET`. **Jangan kongsi.**

**A7.** (Disyorkan) Jalankan **`runSelfTest`** — semua baris patut ✅.
**A8.** (Pilihan) Jalankan **`installCleanupTrigger`** — buang fail imej yatim setiap hari jam 2 pagi.

---

## B. Google OAuth Client ID (untuk "Sign in with Google")

1. Buka <https://console.cloud.google.com> (guna akaun sama) → cipta projek baharu `JEPS Showcase`.
2. **APIs & Services → OAuth consent screen** → User type **External** (atau Internal jika Workspace) → isi nama aplikasi `JEPS Student Showcase`, emel sokongan → Save. Skop: tidak perlu tambah (hanya emel/profil asas). Publish app (In production) supaya akaun guru lain boleh log masuk.
3. **Credentials → Create credentials → OAuth client ID** → Application type **Web application**.
4. **Authorized JavaScript origins**: tambah
   - `https://NAMA-LAMAN-ANDA.netlify.app` (selepas langkah C — boleh kemas kini kemudian)
   - domain sendiri jika ada (cth. `https://showcase.skjalanempat.edu.my`)
   - `http://localhost:8888` (untuk ujian tempatan dengan `netlify dev`)
   Redirect URI: **tidak perlu**.
5. Create → salin **Client ID**. Ini `GOOGLE_CLIENT_ID` (bukan rahsia, tetapi wajib tepat).

---

## C. Frontend & Functions: Netlify

**C1. Muat naik projek** (pilih satu):
- **Cara mudah (tanpa GitHub):** Netlify → *Add new site → Deploy manually* → seret folder `jeps-student-showcase/`.
  *Nota:* deploy manual menyokong Functions jika guna Netlify CLI: `npm i -g netlify-cli` → dalam folder projek: `netlify deploy --prod`.
- **Disyorkan (GitHub):** push folder `jeps-student-showcase/` ke repo GitHub → Netlify → *Add new site → Import from Git* → pilih repo. Build command: *(kosong)*. Publish directory: `.` (sudah ditetapkan dalam `netlify.toml`).

**C2. Pemboleh ubah persekitaran** — *Site configuration → Environment variables → Add*:
| Kunci | Nilai |
|---|---|
| `GAS_URL` | URL dari A5 |
| `GAS_SHARED_SECRET` | nilai dari A6 |
| `SESSION_SECRET` | rentetan rawak ≥ 32 aksara. Jana: buka konsol pelayar dan jalankan `crypto.randomUUID()+crypto.randomUUID()` |
| `GOOGLE_CLIENT_ID` | dari B5 |
| `ALLOWED_EMAIL_DOMAIN` | *(pilihan)* cth. `moe-dl.edu.my` — hanya emel domain ini boleh cuba log masuk |
| `GAS_TIMEOUT_MS` | *(pilihan)* lalai 25000 |

Tandakan skop **Functions** untuk semua. Kemudian **Deploys → Trigger deploy → Deploy site** (env baharu hanya berkuat kuasa selepas deploy semula).

**C3.** Kemas kini *Authorized JavaScript origins* (langkah B4) dengan URL Netlify sebenar.

**C4.** Buka `https://NAMA-LAMAN.netlify.app/admin/` → **Sign in with Google** dengan akaun SUPER_ADMIN.

---

## D. Mula guna
1. **Tetapan & Rujukan → Pentadbir**: tambah emel guru lain (EDITOR/ADMIN).
2. **Urus Murid → Import CSV**: import senarai murid (lajur: NAMA, TAHUN, KELAS, PERSETUJUAN, PAPARAN).
3. Kemas kini **PUBLIC_CONSENT = YA** hanya bagi murid yang ibu bapa/penjaga telah bersetuju (simpan borang fizikal/Google Form sebagai bukti).
4. **Tambah Karya** → terbit → semak laman awam.

---

## E. Had teknikal yang perlu cikgu tahu
| Had | Kesan | Penyelesaian dalam sistem |
|---|---|---|
| Netlify Function: badan permintaan ~6MB | Imej 8MB asal tidak boleh dihantar terus | Pelayar mampatkan imej (maks 2000px, JPEG ~≤3.2MB) sebelum muat naik. Validasi 8MB dibuat pada fail asal. |
| Netlify Function: had masa **10 saat** (pelan percuma) | Muat naik sangat perlahan boleh tamat masa | Satu imej satu permintaan. Jika kerap tamat masa, minta Netlify naikkan had (sehingga 26s). |
| Apps Script: kuota harian (cth. masa jalan, UrlFetch) | Trafik sangat tinggi boleh capai kuota | Cache respons awam 2 minit (Apps Script) + 30s (pelayar). Sesuai untuk saiz sekolah. |
| URL imej `lh3.googleusercontent.com/d/ID` | Bergantung pada tingkah laku Google Drive | Sandaran automatik ke `drive.google.com/thumbnail`. |
| Google Sheets | Prestasi baik hingga beberapa ribu karya | Bacaan berkelompok sekali per permintaan. |

## F. Ujian tempatan (pilihan, untuk pembangun)
```bash
npm i -g netlify-cli
cd jeps-student-showcase
netlify link            # atau netlify init
netlify env:import .env # atau tetapkan env dalam UI
netlify dev             # http://localhost:8888
```
