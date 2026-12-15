# Rencana Perbaikan Integrasi Frontend — Polibatam-surat

Dokumen ini berisi daftar perbaikan **Frontend** (`frontend/src/`) hasil evaluasi integrasi terhadap endpoint **Backend** (lanjutan dari [RENCANA_PERBAIKAN_FRONTEND.md](file:///c:/laragon/www/Polibatam-surat/RENCANA_PERBAIKAN_FRONTEND.md)).

> **Aturan Pengerjaan:** Kerjakan per masalah (`FIX-FE-01` s.d. `FIX-FE-09`), uji langsung dengan server backend & frontend menyala, lalu commit per item ke branch `frontend`.

---

## Daftar Perbaikan Integrasi Frontend

### FIX-FE-01 — Perbaiki Filter Tab Status & `await` Update Status pada Daftar Pengajuan
- **File:** `frontend/src/pages/submission/index.vue`, `frontend/src/views/submission/submission-form-reject-modal.vue`
- **Masalah:**
  - `onChangeTab(tab)` memanggil `router.push(...)` dan `refetch()` tanpa mengubah `activeTab.value = tab` terlebih dahulu, sehingga query status yang dikirim masih memakai tab lama.
  - `handleUpdateStatus` dan submit di modal tolak tidak men-`await` `store.dispatch('submission/UpdateStatus', ...)` sebelum memanggil `refetch()` / menutup modal.
- **Perbaikan:**
  - [ ] Set `activeTab.value = tab` (atau kirim `tab` sebagai parameter `GetReports`) di `onChangeTab`.
  - [ ] Tambahkan `await` pada `store.dispatch('submission/UpdateStatus', ...)` sebelum `refetch()` / tutup modal.

### FIX-FE-02 — Perbaiki Publish (`auto_number`, Input File Kosong), Pratinjau PDF Pasca-Publish, & Lampiran Legacy
- **File:** `frontend/src/pages/submission/form-publish.vue`, `frontend/src/stores/modules/submission.js`, `frontend/src/pages/submission/[id].vue`
- **Masalah:**
  - Di `form-publish.vue`, saat `VFileInput` dikosongkan nilainya adalah array `[]` (tetap truthy di JS), sehingga `if (localFile.value)` menimpa `existingFilepath` menjadi `undefined`.
  - `submission.js` (`Publish`) belum mengirim flag `auto_number` sehingga counter penomoran tidak ikut bertambah otomatis ketika memakai saran `/numbering/preview`.
  - Di `submission/[id].vue`, setelah terbit (`PUBLISHED`), `submission.filepath` berubah menjadi `.pdf`, namun tetap diberikan ke `WordDocumentEditor` dengan tombol label `"Unduh .docx"`. Selain itu `fetchSubmission` tetap memanggil endpoint document/versions/verification meski `GetReport` gagal (`403`/`404`).
  - Di `submission.js` (`SetFormUpdate`), lampiran legacy tanpa `id` disintesis dengan `id: null` sehingga terhapus saat edit.
- **Perbaikan:**
  - [ ] Perbaiki pengecekan file di `form-publish.vue`: `const hasPickedFile = Array.isArray(localFile.value) ? localFile.value.length > 0 : Boolean(localFile.value)`.
  - [ ] Kirim `auto_number: localCode.value === numberingPreview.value?.suggested_code` dari `form-publish.vue` ke action `submission/Publish` (`submission.js`).
  - [ ] Di `submission/[id].vue`, tampilkan tautan/tombol **Unduh PDF Resmi** saat status `PUBLISHED` atau filepath berakhiran `.pdf`, serta hentikan sub-fetch jika `GetReport` gagal.
  - [ ] Tangani `existing_attachments` tanpa `id` di `SetFormUpdate` agar tidak terhapus otomatis kecuali pengguna menghapusnya.

### FIX-FE-03 — Perbaiki Pilihan Kepala Unit pada Modal Unit Kerja
- **File:** `frontend/src/views/unit/unit-form-modal.vue`
- **Masalah:**
  - `AppAutocomplete` memakai `v-model:search="leaderSearch"` + `watchDebounced`. Ketika memilih satu pegawai, Vuetify mengisi `leaderSearch` dengan label lengkap (`"Nama (NIP) — Unit"`), yang memicu `GET /user?search=...` dengan label tersebut sehingga hasil menjadi kosong dan menghapus opsi terpilih dari `leaderOptions`.
- **Perbaikan:**
  - [ ] Cek agar `watchDebounced(leaderSearch)` tidak melakukan fetch ulang jika nilai `leaderSearch` sama dengan label item `form.leader_id` yang sedang dipilih, serta simpan opsi terpilih di `leaderOptions` saat dipilih.

### FIX-FE-04 — Hindari Penimpaan URL Relatif `tte_link` di Halaman Profil
- **File:** `frontend/src/pages/profile.vue`
- **Masalah:**
  - `GET /user/profile` mengembalikan `tte_link` bertipe file dalam bentuk URL lengkap `${APP_URL}/repository/...`. Saat pengguna hanya mengedit `email` atau `line_number` dalam mode URL, `handleSubmit` mengirim ulang full URL tersebut.
- **Perbaikan:**
  - [ ] Jangan kirim field `tte_link` pada payload `UpdateProfile` bila nilainya tidak berubah dari URL preview `/repository/...` bawaan server (atau normalkan path `/repository/` sebelum disimpan).

### FIX-FE-05 — Sinkronkan Menu Vertikal (`UU RI`), Reaktivitas Navigasi, & Bypass Role Admin
- **File:** `frontend/src/navigation/vertical/index.js`, `frontend/src/navigation/horizontal/index.js`, `frontend/src/layouts/components/DefaultLayoutWithVerticalNav.vue`, `frontend/src/layouts/components/DefaultLayoutWithHorizontalNav.vue`, `frontend/src/utils/utils.js`, `frontend/src/plugins/1.router/guards.js`
- **Masalah:**
  - Menu `UU RI` (`to: { name: 'regulation' }`) ada di navigasi horizontal namun hilang di navigasi vertikal, dan label `Pegawai`/`Users` tidak konsisten.
  - `getNavItems()` membaca `localStorage` secara langsung sehingga menu di layout tidak reaktif setelah `app/fetchProfile` atau `user/GetProfile` memperbarui role/verifikator.
  - Helper `hasRole(...roles)` dan `isVerifier()` belum mengikutkan bypass `isAdmin()` seperti di middleware backend (`setup-numbering` juga dapat dibuka untuk `STAFF_TU` sesuai endpoint `GET /numbering` bila diperlukan).
- **Perbaikan:**
  - [ ] Tambahkan menu `UU RI` (`{ title: 'UU RI', icon: { icon: 'tabler-book' }, to: { name: 'regulation' } }`) ke `navigation/vertical/index.js` dan samakan label menu Setup.
  - [ ] Terima objek `user` reaktif dari Vuex store (`store.state.app.user`) pada `getNavItems(user)` sehingga menu langsung ter-update setelah login/profile fetch.
  - [ ] Tambahkan bypass `isAdmin(user)` di `hasRole` dan selaraskan pengecekan akses halaman setup.

### FIX-FE-06 — Perbaiki Notifikasi Dropdown (`remove.stop`, Badge `unread_count`, & Error Rollback)
- **File:** `frontend/src/@core/components/Notifications.vue`, `frontend/src/layouts/components/NavBarNotifications.vue`, `frontend/src/stores/modules/notification.js`
- **Masalah:**
  - Klik ikon hapus (`X`) tidak memakai `.stop`, sehingga ikut memicu `@click` item (`MarkRead` + redirect ke halaman pengajuan).
  - Badge dropdown dihitung dari daftar client (maksimal 30 item terbaru dari backend) alih-alih `unread_count` server; selain itu belum memakai `?unread_only=true`.
  - Mutasi optimistik di `stores/modules/notification.js` tidak melakukan rollback / menampilkan toast error ketika request gagal, dan tombol `View All Notifications` belum memiliki aksi.
- **Perbaikan:**
  - [ ] Ubah `@click="$emit('remove', notification.id)"` menjadi `@click.stop="$emit('remove', notification.id)"` di `Notifications.vue`.
  - [ ] Kirim `?unread_only=true` pada `GetNotifications` untuk dropdown (atau sinkronkan `totalBadgeCount` dari `store.state.notification.unread_count`).
  - [ ] Simpan snapshot untuk rollback state & tampilkan `toast.error` bila `MarkRead`/`MarkAllRead`/`RemoveNotification` gagal, serta arahkan/nonaktifkan tombol `View All Notifications` sesuai kebutuhan.

### FIX-FE-07 — Edit User Opsional Bisa Dikosongkan & Cegah Double Request Pencarian Pegawai
- **File:** `frontend/src/views/user/user-form-modal.vue`, `frontend/src/pages/setup/user.vue`
- **Masalah:**
  - Saat edit pegawai, field opsional yang dikosongkan diubah ke `undefined` sehingga Axios menghapus key tersebut dari JSON dan backend tidak mengosongkan nilai lama di DB.
  - Di `pages/setup/user.vue`, `@update:model-value="onSearch"` dan `VDataTableServer :search` memicu dua request `GET /user` berurutan tiap mengetik pencarian.
- **Perbaikan:**
  - [ ] Kirim `""` / `null` (khususnya saat `isEdit`) untuk `email`, `gelar_dpn`, `gelar_blk`, `unit`, `staff`, dan `status_karyawan` agar dapat dikosongkan.
  - [ ] Gunakan satu sumber pemicu fetch (`watchDebounced` atau `@update:options`) saat pencarian di `pages/setup/user.vue`.

### FIX-FE-08 — Perbaiki Typo Kurung Kurawal & Pertahankan Filter di Master Template/Jenis Naskah
- **File:** `frontend/src/pages/setup/template.vue`, `frontend/src/stores/modules/template.js`, `frontend/src/stores/modules/document-type.js`
- **Masalah:**
  - Baris 553 di `setup/template.vue` tertulis `({ { field.key } })` (berspasi), sehingga menampilkan teks mentah di dialog pratinjau field.
  - Input `field.key` dan `field.label` di modal tambah/edit template belum memakai `:rules="[requiredValidator]"`.
  - Mutasi `Create`/`Update`/`ToggleStatus`/`Delete` di `template.js` & `document-type.js` me-refresh daftar tanpa mempertahankan kata kunci pencarian/filter jenis aktif.
- **Perbaikan:**
  - [ ] Ubah `({ { field.key } })` menjadi `({{ field.key }})` dan pasang `:rules="[requiredValidator]"` pada input `field.key` & `field.label`.
  - [ ] Simpan filter aktif di `state.filter` pada `GetTemplates` & `GetDocumentTypes` agar refresh setelah mutasi tidak menghilangkan filter.

### FIX-FE-09 — Perbaiki Form & Tabel Arsip Dokumen (`Units`, Error Handling, Date Range) & Duplikasi Fetch Verifikasi
- **File:** `frontend/src/components/organisms/document/document-form-modal.vue`, `frontend/src/components/molecules/TableSelectUser.vue`, `frontend/src/components/molecules/TableSelectUnit.vue`, `frontend/src/components/molecules/TableSelectGroup.vue`, `frontend/src/stores/modules/document.js`, `frontend/src/components/molecules/DocumentDataTable.vue`, `frontend/src/pages/verification/index.vue`
- **Masalah:**
  - `document-form-modal.vue` memblokir submit jika `users` dan `groups` kosong meskipun tab `Unit` sudah dipilih; selain itu `<VWindow>` tanpa `eager` menyebabkan komponen `TableSelectUnit` / `TableSelectGroup` tidak menerima nilai awal edit saat tab belum dibuka.
  - `document.js` mengakses `error.response.data.message` tanpa optional chaining (`?.`), dan `Create`/`Update` menimpa filter `start_date`/`end_date`/`selectedDocType` saat refresh `GetReports`.
  - `DocumentDataTable.vue` memiliki `<RouterLink to="#">` tanpa `.prevent`, referensi `DocumentDetailModal` yang salah event close, serta memicu duplicate fetch saat mount; di `pages/verification/index.vue` `onMounted` + `VDataTableServer` juga menembak `GetApprovals` dua kali dan `onChangeStage` bergantung pada state ref.
- **Perbaikan:**
  - [ ] Izinkan submit dokumen jika salah satu dari `users`, `groups`, atau `units` terisi; pasang `eager` pada `<VWindow>` dan `{ immediate: true }` di watcher `TableSelectUser`/`TableSelectUnit`/`TableSelectGroup`.
  - [ ] Ganti `error.response.data.message` menjadi `error.response?.data?.message` dan simpan parameter query terakhir pada `stores/modules/document.js` saat refresh.
  - [ ] Rapikan `@click.prevent` & initial fetch tunggal di `DocumentDataTable.vue` dan `pages/verification/index.vue`.
