# Third-Party Licenses — SEPAKAT (Polibatam-surat)

Aplikasi **Polibatam-surat (SEPAKAT)** memanfaatkan pustaka sumber terbuka berikut sesuai deklarasi `package.json` pada `backend/` dan `frontend/`. Untuk teks lisensi lengkap masing-masing dependensi, lihat berkas `LICENSE` di direktori paket terkait di dalam `node_modules/`.

## 1. Dependensi Utama Backend (`backend/package.json`)

| Paket | Versi / Rentang | Lisensi Umum | Peran di Aplikasi |
| --- | --- | --- | --- |
| `express` | `^4.19.2` | MIT | HTTP server & routing REST API |
| `@prisma/client` / `prisma` | `5.15.0` | Apache-2.0 | ORM & migrasi skema PostgreSQL |
| `argon2` | `^0.40.3` | MIT | Hashing kriptografi |
| `axios` | `^1.7.2` | MIT | HTTP client ke API Polibatam |
| `cheerio` | `^1.0.0` | MIT | Parsing DOM/XML HTML & OOXML `.docx` |
| `cookie-parser` | `^1.4.6` | MIT | Middleware parsing cookie |
| `cors` | `^2.8.5` | MIT | Pengaturan CORS origin API |
| `crypto-js` | `^4.2.0` | MIT | Utilitas enkripsi |
| `docxtemplater` | `^3.55.9` | MIT | Pengisian placeholder dokumen `.docx` |
| `dotenv` | `^16.4.5` | BSD-2-Clause | Pembacaan variabel `.env` |
| `envalid` | `^8.0.0` | MIT | Validasi konfigurasi environment |
| `jsonwebtoken` | `^9.0.2` | MIT | Penandatanganan & verifikasi token JWT |
| `moment` | `^2.30.1` | MIT | Pemformatan tanggal & waktu |
| `morgan` | `^1.10.0` | MIT | Logging HTTP request |
| `multer` | `1.4.5-lts.1` | MIT | Penanganan upload `multipart/form-data` |
| `nodemailer` | `^10.6.3` | MIT-0 / MIT | Pengiriman notifikasi email SMTP |
| `pdfkit` | `^0.21.0` | MIT | Generator PDF fallback |
| `pizzip` | `^3.1.7` | MIT | Baca/tulis arsip ZIP `.docx` dan backup |
| `puppeteer-core` | `^26.0.0` | Apache-2.0 | Render HTML ke PDF resmi A4 via Chrome/Edge |
| `qrcode` | `^1.5.4` | MIT | Pembangkit QR Code Tanda Tangan Elektronik (TTE) |
| `redis` | `^4.6.14` | MIT | Klien Redis opsional |
| `winston` | `^3.13.0` | MIT | Logger aplikasi terstruktur |
| `zod` | `^3.23.8` | MIT | Validasi skema payload request |

## 2. Dependensi Utama Frontend (`frontend/package.json`)

| Paket | Versi / Rentang | Lisensi Umum | Peran di Aplikasi |
| --- | --- | --- | --- |
| `vue` | `^3.3.4` | MIT | Framework antarmuka reaktif |
| `vuetify` | `3.3.22` | MIT | Pustaka komponen UI Material |
| `vuex` / `pinia` | `^4.1.0` / `^2.1.7` | MIT | Manajemen state aplikasi |
| `vue-router` | `^4.2.5` | MIT | Routing halaman & guard role |
| `@casl/ability` / `@casl/vue` | `^6.5.0` / `^2.2.1` | MIT | Kontrol otorisasi tampilan UI |
| `@tiptap/vue-3` & ekstensi (`starter-kit`, `table*`, `image`, `link`, dll.) | `2.1.12` | MIT | Editor dokumen Word berbasis HTML A4 |
| `axios` | `^1.7.2` | MIT | Klien API backend dengan interceptor JWT |
| `xlsx` | `0.20.3` (SheetJS CE tarball) | Apache-2.0 | Parsing & ekspor file Excel `.xlsx` |
| `qrcode` | `^1.5.4` | MIT | Pratinjau QR Code TTE pada penerbitan |
| `apexcharts-clevision` / `chart.js` / `vue-chartjs` | `^3.28.5` / `^4.4.0` / `^5.2.0` | MIT | Grafik statistik dashboard |
| `moment` | `^2.30.1` | MIT | Pemformatan tanggal |
| `sweetalert2` | `^11.12.2` | MIT | Dialog konfirmasi aksi |
| `vue-sonner` | `^1.1.3` | MIT | Notifikasi toast |
| `vue3-perfect-scrollbar` | `^1.6.1` | MIT | Custom scrollbar pada drawer & navigasi |
| `vue-flatpickr-component` | `11.0.3` | MIT | Komponen input tanggal |
| `vue-i18n` | `^9.5.0` | MIT | Dukungan lokalisasi |
| `Vuexy VueJS Admin Template` | `9.0.1` | Komersial (ThemeSelection) | Basis template admin UI frontend (lihat catatan `private: true` di `frontend/package.json`) |

> **Catatan:** Karena basis template UI frontend (`vuexy-vuejs-admin-template`) bersifat privat/komersial (`"private": true`), pastikan distribusi atau publikasi kode sumber tetap mematuhi ketentuan lisensi template tersebut dan kebijakan internal Politeknik Negeri Batam.
