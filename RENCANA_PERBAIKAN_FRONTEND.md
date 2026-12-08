# Rencana Perbaikan Frontend (Per FR) — Polibatam-surat

Dokumen ini berisi rincian pekerjaan **Frontend** (`frontend/src/`) untuk melengkapi kebutuhan fungsional yang masih berstatus **Parsial** atau **Belum Ada** setelah sinkronisasi terakhir dari `origin/main` (`606db35`).

> **Catatan hasil pull `origin/main`:** Halaman manajemen template ([template.vue](file:///c:/laragon/www/Polibatam-surat/frontend/src/pages/setup/template.vue)) dan [WordDocumentEditor.vue](file:///c:/laragon/www/Polibatam-surat/frontend/src/components/organisms/submission/WordDocumentEditor.vue) sudah masuk dari `origin/main`, sehingga gap `FR-30` di sisi UI sudah tersedia dan tinggal diselaraskan dengan master jenis naskah dinas & hak akses.

---

## Rincian Perbaikan Frontend per FR

### FR-02 — Hak Akses Berbasis Role (`Parsial`)
- **Kondisi saat ini:** `utils/utils.js` dan navigasi (`navigation/vertical/index.js`, `navigation/horizontal/index.js`) hanya mengecek boolean `is_admin` dan `verifier_stages`.
- **Perbaikan:**
  - [x] Tambah helper `getUserRole()`, `hasRole(...roles)`, `isStaffTU()`, `isPimpinan()` di `frontend/src/utils/utils.js`.
  - [x] Perbarui guard tampilan menu di `navigation/vertical/index.js` dan `navigation/horizontal/index.js` serta guard tombol aksi di halaman `submission`, `verification`, `document`, dan `setup/*`.
  - [x] Tambah route guard di router (`frontend/src/plugins/1.router/`) agar halaman khusus Admin (seperti `setup-template`, `setup-verification`, `setup-numbering`, `setup-backup`) mengarahkan ke `/403` atau `/` jika diakses user tidak berwenang.

### FR-03 — Admin Mengelola Data Pengguna (`Parsial`)
- **Kondisi saat ini:** `frontend/src/pages/setup/user.vue` hanya memiliki pencarian, tombol `Generate Pegawai`, modal detail, dan toggle `is_admin`.
- **Perbaikan:**
  - [x] Tambah tombol **Tambah Pegawai** & aksi **Edit** / **Nonaktifkan (Hapus)** di `pages/setup/user.vue` (khusus Admin).
  - [x] Buat modal form tambah/edit user (`views/user/user-form-modal.vue`) dan action store di `stores/modules/user.js` (`CreateUser`, `UpdateUser`, `DeleteUser`).

### FR-04 — Admin Menetapkan & Mengubah Role Pengguna (`Parsial`)
- **Kondisi saat ini:** Di `pages/setup/user.vue`, kolom Role hanya menampilkan chip `Admin` / `Pegawai` dengan aksi toggle.
- **Perbaikan:**
  - [x] Ganti aksi toggle `Admin`/`Pegawai` di `pages/setup/user.vue` menjadi dialog/select **Ubah Role** (`ADMIN`, `STAFF_TU`, `VERIFIKATOR`, `PIMPINAN`, `PEGAWAI`) dan tampilkan badge warna per role.
  - [x] Perbarui `stores/modules/user.js` (`ToggleRole` → `UpdateRole`) agar mengirim `role` ke backend.

### FR-05 — Admin Mengelola Master Jenis Naskah Dinas & Template (`Parsial`)
- **Kondisi saat ini:** `pages/setup/template.vue` sudah ada, tetapi pilihan jenis surat di `template.vue:36` dan `submission/form.vue:137` masih hardcoded.
- **Perbaikan:**
  - [x] Buat tab atau halaman pengelolaan **Master Jenis Naskah Dinas** (bisa sebagai tab di `pages/setup/template.vue` agar ringkas) dengan CRUD ke `/document-types` dan store `stores/modules/document-type.js` (atau di `template.js`).
  - [x] Ganti daftar jenis surat hardcoded di `pages/setup/template.vue` dan `pages/submission/form.vue` dengan data aktif dari master jenis naskah dinas.

### FR-06 — Admin Mengelola Unit Kerja & Group (`Parsial`)
- **Kondisi saat ini:** `pages/setup/group/` sudah full CRUD, sedangkan `pages/setup/unit.vue` hanya punya tombol `Generate Unit` dan tabel daftar.
- **Perbaikan:**
  - [x] Tambah tombol **Tambah Unit** dan kolom aksi (**Edit** / **Hapus**) di `pages/setup/unit.vue` (khusus Admin), lengkap dengan pilihan **Kepala Unit** (`leader_id` dari daftar pegawai).
  - [x] Tambah action store `CreateUnit`, `UpdateUnit`, `DeleteUnit` di `stores/modules/unit.js`.

### FR-09 — Pegawai yang Di-Tag Dapat Melihat Pengajuan Terkait (`Parsial`)
- **Kondisi saat ini:** Pengajuan yang di-tag ke pegawai/unit/group belum memiliki penanda/tab khusus di daftar pengajuan.
- **Perbaikan:**
  - [ ] Perbarui `pages/submission/index.vue` agar menampilkan daftar pengajuan yang ditandai ke user login (dari response `GET /submission` yang sudah diperluas backend) dengan badge/indikator peran user pada pengajuan tersebut (`Pengusul` vs `Ditandai`).

### FR-12 — Multi-Lampiran dalam Satu Pengajuan (`Belum`)
- **Kondisi saat ini:** `pages/submission/form.vue` hanya menerima 1 file lampiran dan `pages/submission/[id].vue` hanya menampilkan 1 link `Unduh Lampiran`.
- **Perbaikan:**
  - [ ] Ubah `VFileInput` lampiran di `pages/submission/form.vue` menjadi `multiple` + tampilkan daftar lampiran yang sudah diunggah beserta tombol hapus per lampiran saat edit.
  - [ ] Perbarui pengiriman `FormData` di `stores/modules/submission.js` untuk mengirim array file lampiran.
  - [ ] Perbarui bagian **Lampiran** di `pages/submission/[id].vue` untuk me-render daftar seluruh `submission.attachments` beserta tombol unduh masing-masing.

### FR-13 — Cari & Filter Naskah Berdasarkan Jenis Naskah Dinas (`Parsial`)
- **Kondisi saat ini:** `pages/submission/index.vue` hanya punya tab status (`ALL`, `POSTED`, `APPROVED`, dll.) dan search teks; `DocumentDataTable.vue` dipisah per jenis di halaman berbeda.
- **Perbaikan:**
  - [ ] Tambah dropdown filter **Jenis Naskah Dinas** di toolbar `pages/submission/index.vue` dan kirim parameter `type` ke `stores/modules/submission.js`.
  - [ ] Tambah opsi filter jenis naskah dinas pada `DocumentDataTable.vue` / halaman arsip terpadu bila menampilkan lebih dari satu jenis surat.

### FR-15 — Tampilkan Terpisah Waktu Draft, Pengajuan, dan Penerbitan (`Parsial`)
- **Kondisi saat ini:** `pages/submission/[id].vue` hanya menampilkan `created_at` dan `updated_at`.
- **Perbaikan:**
  - [ ] Tampilkan tiga field waktu terpisah di `pages/submission/[id].vue` dan `pages/document/[id]/index.vue`: **Waktu Draft Dibuat (`drafted_at`)**, **Waktu Diajukan (`submitted_at`)**, dan **Waktu Diterbitkan (`published_at`)**.

### FR-22 — Verifikator Menyetujui, Meminta Revisi, atau Menolak (`Parsial`)
- **Kondisi saat ini:** `pages/verification/index.vue`, `pages/submission/[id].vue`, dan `views/verification/verification-decision-dialog.vue` hanya menyediakan 2 tombol (`Setujui` dan `Tolak`).
- **Perbaikan:**
  - [ ] Tambah tombol/opsi **Minta Revisi** (`action = "REVISION"`) di `pages/verification/index.vue`, `pages/submission/[id].vue`, dan `views/verification/verification-decision-dialog.vue` (dengan catatan revisi wajib).
  - [ ] Bedakan tampilan status `REVISION` (mis. warna `warning` / label `Perlu Revisi`, masih bisa diedit & diajukan ulang di `form.vue`) vs `REJECTED` (warna `error` / label `Ditolak`, read-only permanen).
  - [ ] Perbarui `ChipSubmissionStatus.vue` untuk mendukung status `REVISION`.

### FR-23 — Alur Verifikasi 3 Tahap, Anti-Bentrok & Transparansi Hover di Daftar Persetujuan (`Parsial`)
- **Kondisi saat ini:** Label tahap di `VerificationStepper.vue` dan `setup/verification.vue` mengikuti konfigurasi stage default lama; halaman `pages/verification/index.vue` belum menampilkan preview progres persetujuan saat hover sebelum klik detail.
- **Perbaikan:**
  - [ ] Pastikan `VerificationStepper.vue`, `pages/verification/index.vue`, dan `pages/setup/verification.vue` menampilkan label tahap sesuai nama stage dari backend (`Atasan Langsung / Kepala Unit` → `Wakil Direktur` → `Direktur Polibatam`) dan tidak bergantung pada daftar tahap hardcoded di frontend.
  - [ ] **Transparansi detail persetujuan (Hover):** Di `pages/verification/index.vue`, tambahkan `VTooltip` / `VMenu open-on-hover` pada baris/judul pengajuan (sebelum klik detail) yang menampilkan progres Tahap 1–3 (verifikator, status, tanggal disetujui, catatan, serta info ringkas unit/lampiran), beserta ikon info tap sebagai fallback untuk perangkat layar sentuh.
  - [ ] **Anti-bentrok multi-verifikator:** Setelah aksi Setujui/Revisi/Tolak, langsung refresh antrean `GetApprovals` dan tampilkan pesan yang jelas jika tahap tersebut ternyata sudah diputuskan lebih dulu oleh verifikator lain di tahap yang sama.

### FR-24 — Notifikasi Email & Sembunyikan Notifikasi Terbaca dari Dropdown (`Backend-dominant + UI`)
- **Catatan:** Pengiriman email dijalankan oleh backend; notifikasi in-app di dropdown (`NavBarNotifications.vue`) saat ini masih tetap tampil meski sudah diklik (`MarkRead`).
- **Perbaikan:**
  - [ ] Tampilkan informasi ringkas pada toast/alert setelah submit atau keputusan verifikasi (mis. *"Keputusan tersimpan dan notifikasi telah dikirim ke pihak terkait"*).
  - [ ] **Sembunyikan setelah diklik:** Di `layouts/components/NavBarNotifications.vue` (dan/atau `stores/modules/notification.js`), saat notifikasi diklik tetap panggil `MarkRead` (`is_read = true` di DB tanpa `DELETE`), dan filter daftar dropdown agar hanya menampilkan item yang belum dibaca (`!n.isSeen`) sehingga item langsung hilang dari dropdown begitu diklik.

### FR-25, FR-27, FR-28, FR-29 — Finalisasi PDF, Profil & Link TTE, Barcode & Unduh PDF (`Parsial / Belum`)
- **Kondisi saat ini:** Belum ada halaman profil pengguna untuk menyimpan link TTE masing-masing; `pages/submission/form-publish.vue` masih mengizinkan upload manual DOCX/PDF tanpa pratinjau barcode dan tanpa generasi PDF otomatis; `pages/document/[id]/index.vue` mengunduh file mentah `report.filepath`.
- **Perbaikan:**
  - [x] (**FR-27 — Halaman Profil & Link TTE**) Buat halaman baru `frontend/src/pages/profile.vue` (tautkan di menu profil navbar / sidebar) agar setiap pengguna dapat melihat profilnya dan menginput/mengunggah **link TTE masing-masing** (`tte_link`), beserta action store `GetProfile` & `UpdateProfile`.
  - [ ] (**FR-25, FR-27, FR-28**) Di `pages/submission/form-publish.vue`: tampilkan info/pratinjau penandatangan, status/link TTE profil, dan QR/barcode (memuat nama, NIK/NIP, judul dokumen, dan link TTE) yang akan disematkan saat finalisasi menjadi PDF resmi.
  - [ ] (**FR-29**) Di `pages/document/[id]/index.vue` dan `DocumentDataTable.vue` (`AppDownloadButton.vue`): arahkan tombol unduh ke endpoint download PDF resmi (`/document/:id/download`) dengan label jelas **Unduh PDF Resmi**, serta tampilkan informasi validasi barcode & link TTE di detail dokumen.

### FR-26 — Pola Penomoran Surat & Penyesuaian Nomor (`Parsial`)
- **Kondisi saat ini:** Input `No Surat*` di `pages/submission/form-publish.vue` diisi manual kosong.
- **Perbaikan:**
  - [ ] Tambah halaman/tab pengaturan **Pola Penomoran Surat** (`pages/setup/numbering.vue`, khusus Admin) untuk mengatur format pola & reset counter.
  - [ ] Di `pages/submission/form-publish.vue`: panggil `GET /numbering/preview?type=...` untuk mengisi otomatis saran nomor surat yang tetap dapat diedit/disesuaikan oleh Admin/TU sebelum klik **Terbitkan**.

### FR-30 — Admin Kelola Template Editable dengan Pembatasan Akses (`Parsial`)
- **Kondisi saat ini:** Halaman `pages/setup/template.vue` sudah ada dan menunya hanya muncul jika `is_admin`, tetapi belum ada proteksi route level jika URL diakses langsung.
- **Perbaikan:**
  - [x] Tambah meta/guard akses Admin pada route `/setup/template` (terhubung dengan perbaikan guard `FR-02`) dan pastikan error 403 dari backend tertangani rapi.

### FR-31 — Riwayat Versi Dokumen Hasil Revisi (`Belum`)
- **Kondisi saat ini:** Tidak ada tampilan daftar versi dokumen di detail pengajuan.
- **Perbaikan:**
  - [ ] Tambah section/tab **Riwayat Versi Dokumen** di `pages/submission/[id].vue` (ambil dari `GET /submission/:id/versions`) yang menampilkan nomor versi, pembuat, waktu, badge **Versi Aktif/Terbit**, serta tombol pratinjau/unduh per versi.

### FR-34 — Backup & Pemulihan Data serta Dokumen (`Belum`)
- **Kondisi saat ini:** Belum ada antarmuka backup/restore di frontend.
- **Perbaikan:**
  - [x] Tambah halaman `pages/setup/backup.vue` (khusus Admin, tampil di menu Setup) berisi tombol **Unduh Backup (.zip)** (`POST /backup/export`) dan form **Pulihkan Backup** (`POST /backup/restore`) dengan konfirmasi `SweetAlert2`.

### FR-35 — Mendukung Berbagai Jenis Naskah Dinas Resmi (`Parsial`)
- **Kondisi saat ini:** Di `navigation/vertical/index.js` hanya ada menu `Surat Keputusan`; di `pages/submission/form.vue:137` pilihan `Jenis Surat*` hanya `['SK Honor', 'SK Non-Honor', 'Perdir']` (tidak ada `Surat Tugas` dan belum dinamis).
- **Perbaikan:**
  - [x] Kembalikan & perluas akses menu naskah dinas di `navigation/vertical/index.js` & `navigation/horizontal/index.js` (tampilkan `Surat Keputusan`, `Surat Tugas`, atau halaman arsip **Naskah Dinas** dengan filter jenis dinamis).
  - [x] Muat dropdown `Jenis Surat*` di `pages/submission/form.vue` secara dinamis dari master jenis naskah dinas (`FR-05`), termasuk `Surat Tugas` & jenis resmi lainnya.
