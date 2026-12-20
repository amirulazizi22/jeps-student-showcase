# JEPS STUDENT SHOWCASE — Laman (Netlify)
*Every Student Has a Story to Tell.* · SK Jalan Empat, Bandar Baru Bangi

Laman statik (HTML/CSS/Vanilla JS) + Netlify Functions sebagai gerbang API selamat ke Google Apps Script.

```
index.html, gallery.html, artwork.html, portfolio.html, subject.html, featured.html, 404.html
admin/        index (log masuk), dashboard, artworks, upload, students, settings, logs
assets/css    style.css (awam), admin.css
assets/js     api.js, ui.js, home/gallery/artwork/portfolio/subject/featured.js
assets/js/admin  core.js, login.js, dashboard.js, artworks.js, upload.js, students.js, settings.js, logs.js
netlify/functions  public-api.js, admin-api.js
netlify/lib        gas.js (HMAC, sesi, pengesahan Google ID token)
netlify.toml       redirect /api/*, header keselamatan (CSP)
```

Env diperlukan: `GAS_URL`, `GAS_SHARED_SECRET`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID` (pilihan: `ALLOWED_EMAIL_DOMAIN`).
Panduan penuh: lihat folder `docs/` dalam pakej.
