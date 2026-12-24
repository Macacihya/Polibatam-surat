# Polibatam-surat (SEPAKAT — Aplikasi Pengajuan & Distribusi SK)

Aplikasi web **Pengajuan dan Distribusi Surat Keputusan (SK) & Peraturan Direktur** Politeknik Negeri Batam dengan dukungan penyusunan dokumen Word berbasis editor Tiptap, alur verifikasi berantai 3 tahap (Unit, Bagian Umum, Pimpinan), penerbitan PDF resmi dengan QR Code Tanda Tangan Elektronik (TTE), serta manajemen arsip naskah dinas.

- **Repositori GitHub:** https://github.com/Macacihya/Polibatam-surat
- **Branch Pengembangan Aktif:** `frontend` / `main`

---

## Arsitektur & Teknologi

| Komponen | Direktori | Teknologi Utama |
| --- | --- | --- |
| **Backend API** | `backend/` | Node.js, TypeScript, Express, Prisma ORM, PostgreSQL 16, PDFKit, Puppeteer Core, QRCode, Nodemailer |
| **Frontend Web** | `frontend/` | Vue 3, Vite, Vuetify 3, Vuex, Vue Router, Tiptap Editor (`@tiptap/vue-3` + extension table) |
| **Database** | `backend/docker-compose.yml` | PostgreSQL 16 (`db-pbl-sk-polibatam`) |

---

## Prasyarat

- **Node.js** >= 18.x (disarankan v20 LTS)
- **pnpm** (manajer paket utama untuk `backend/` dan `frontend/`)
- **PostgreSQL 16** (bisa dijalankan via **Docker** menggunakan `backend/docker-compose.yml` atau PostgreSQL lokal)

---

## Cara Instalasi & Menjalankan Lokal

### 1. Kloning Repositori

```bash
git clone https://github.com/Macacihya/Polibatam-surat.git
cd Polibatam-surat
```

### 2. Jalankan Database PostgreSQL (Opsional via Docker)

```bash
cd backend
docker compose up -d
```

Service PostgreSQL di `backend/docker-compose.yml` berjalan pada port `54324` (`postgresql://postgres:postgres@localhost:54324/db-pbl-sk-polibatam?schema=public`).

### 3. Konfigurasi Variabel Lingkungan

Salin file contoh `.env.example` pada masing-masing direktori:

**Backend (`backend/.env`):**
```bash
cp backend/.env.example backend/.env
```

**Frontend (`frontend/.env` dan `frontend/.env.local`):**
```bash
cp frontend/.env.example frontend/.env
```

Untuk pengembangan lokal, sesuaikan `frontend/.env` ke URL backend lokal (`http://localhost:4005/api/v1`) dan pastikan `frontend/.env.local` berisi `VITE_VERIFICATION_MOCK=false` agar seluruh alur verifikasi memakai API backend nyata.

### 4. Instalasi & Setup Backend

```bash
cd backend
pnpm install
npx prisma generate
npx prisma db push
npx prisma db seed
pnpm run dev
```

Backend berjalan di `http://localhost:4005` dengan prefix API `/api/v1` (sesuai `API_PORT` dan `API_VERSION`).

Untuk menjalankan test backend:
```bash
pnpm --dir backend test
```

### 5. Instalasi & Setup Frontend

Buka terminal baru:

```bash
cd frontend
pnpm install
pnpm run dev
```

Frontend Vite berjalan di `http://localhost:5173`. Untuk build produksi:

```bash
pnpm --dir frontend build
```

Konfigurasi SPA rewrite untuk deployment Vercel tersedia di `frontend/vercel.json`.

---

## Konfigurasi Variabel Lingkungan (`.env.example`)

### Backend (`backend/.env.example`)

| Variabel | Contoh / Default | Keterangan |
| --- | --- | --- |
| `POLIBATAM_API_URL` | `https://sid.polibatam.ac.id/api/v1.php` | Endpoint API autentikasi DokPol Polibatam |
| `POLIBATAM_API_USERNAME` | `(kosong / username API)` | Akun service API Polibatam untuk sinkronisasi Pegawai & Unit |
| `POLIBATAM_API_PASSWORD` | `(kosong / password API)` | Password service API Polibatam |
| `ALLOW_DUMMY_LOGIN` | `false` | Set `true` hanya di pengembangan lokal (otomatis mati jika `NODE_ENV=production`) |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:54324/db-pbl-sk-polibatam?schema=public` | Koneksi string PostgreSQL untuk Prisma |
| `API_VERSION` | `api/v1` | Prefix versi endpoint REST API |
| `API_PORT` | `4005` | Port HTTP server backend |
| `APP_URL` | `http://localhost:4005` | Base URL backend untuk tautan berkas/repository |
| `LOG_DIR` | `./logs` | Direktori penyimpanan log aplikasi |
| `ENCRYPTION_KEY` | `(string 32 karakter acak)` | Kunci enkripsi aplikasi |
| `JWT_SECRET` | `(string acak yang kuat)` | Secret penandatanganan token JWT |
| `JWT_EXPIRES_IN` | `7d` | Masa berlaku token JWT |
| `FRONTEND_URL` | `http://localhost:5173` | Origin frontend yang diizinkan (CORS & tautan) |
| `SMTP_HOST` | `(kosong / host SMTP)` | Host server SMTP untuk notifikasi email |
| `SMTP_PORT` | `587` | Port server SMTP |
| `SMTP_SECURE` | `false` | Gunakan TLS langsung (`true`/`false`) |
| `SMTP_USER` | `(kosong / username SMTP)` | Username autentikasi SMTP |
| `SMTP_PASS` | `(kosong / password SMTP)` | Password autentikasi SMTP |
| `SMTP_FROM` | `"SEPAKAT Polibatam <no-reply@polibatam.ac.id>"` | Alamat pengirim email notifikasi |

### Frontend (`frontend/.env.example` & `frontend/.env.local`)

| File | Variabel | Contoh / Default | Keterangan |
| --- | --- | --- | --- |
| `frontend/.env.example` | `VITE_API_BASE_URL` | `https://sk.polibatam.ac.id/backend/api/v1` | URL base API backend (untuk lokal gunakan `http://localhost:4005/api/v1`) |
| `frontend/.env.local` | `VITE_VERIFICATION_MOCK` | `false` | Menonaktifkan data mock verifikasi agar terhubung ke backend nyata |

---

## Kredensial Uji (Akun Dummy Penguji / Evaluator)

Di lingkungan pengembangan/staging tanpa akses langsung ke jaringan internal DokPol Polibatam, `backend/app/auth/auth.Controller.ts` dan `backend/prisma/seed.ts` menyediakan akun uji bawaan berikut (pencocokan `username` bersifat *case-insensitive*; isi kolom password dengan teks apa saja yang tidak kosong di halaman login):

| Username (beserta Alias) | Nama Lengkap | Role | Unit | Fungsi Uji Utama |
| --- | --- | --- | --- | --- |
| `admin` | Super Administrator (Dummy) | `ADMIN` (`is_admin: true`) | Pusat Informasi & Komputer (P3M) | Setup user, unit, template, jenis naskah, kelola semua tahap & ganti verifikator pengganti |
| `administrasi` | Regina Administrasi, S.Sos (Dummy) | `ADMIN` (`is_admin: true`) | Urusan Administrasi | Akses penuh administrasi & pengelolaan dokumen |
| `dosen` *(alias: `budi`, `budisantoso`)* | Dr. Budi Santoso, M.Kom (Dummy) | `PEGAWAI` | Jurusan Teknik Informatika | Pengusul surat (buat draf Word, ajukan verifikasi, revisi, lihat status) |
| `198001012005` *(alias: `ahmad`, `ahmadfauzi`)* | Ahmad Fauzi, M.T. | `VERIFIKATOR` | Jurusan Teknik Elektro | Verifikator Tahap 1 (Verifikasi Unit), isi Profil & Link TTE |
| `staff` *(alias: `siti`, `sitirahmawati`)* | Siti Rahmawati, S.tr.kom | `STAFF_TU` | Bagian Umum & Keuangan | Verifikator Tahap 2 (Bagian Umum) & Penerbitan SK/PDF resmi (`form-publish`) |
| `197903032003` *(alias: `hendra`, `hendrawijaya`, `wadir`, `wakildirektur`)* | Hendra Wijaya, M.si. | `PIMPINAN` | Wakil Direktur I | Verifikator Tahap 3 (Pimpinan) / kandidat pimpinan |
| `direktur` | Ir. Bambang Hendrawan, S.T., M.S.M., Ph.D. (Direktur) | `PIMPINAN` | Pimpinan Politeknik Negeri Batam | Verifikator Tahap 3 (Penandatangan TTE akhir & QR PDF) |

> **Catatan Mode Uji:** Akun dummy hanya aktif jika `ALLOW_DUMMY_LOGIN=true` dan `NODE_ENV !== "production"`. Semua username di atas dapat login memakai password non-kosong apa saja (misalnya `123456`). Jika `ALLOW_DUMMY_LOGIN=false` atau memakai akun lain, backend akan memanggil endpoint `POLIBATAM_API_URL`.

---

## Verifikasi & Lisensi

```bash
# Typecheck & tes backend
cd backend && npx tsc --noEmit && pnpm test

# Tes & lint frontend
cd frontend && node --test tests/*.test.mjs && npx eslint -c .eslintrc.cjs --quiet src/
```

Daftar lisensi pustaka pihak ketiga dan catatan template UI tercatat pada berkas [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
