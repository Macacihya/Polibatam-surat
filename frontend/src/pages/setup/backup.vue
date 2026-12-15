<template>
  <div>
    <VCard
      title="Backup & Pemulihan Data (Restore)"
      subtitle="Ekspor seluruh data database beserta berkas dokumen (.zip), atau pulihkan dari arsip backup"
      class="mb-6"
    >
      <VDivider />

      <VCardText>
        <VAlert
          variant="tonal"
          color="warning"
          icon="tabler-shield-lock"
          class="mb-6"
        >
          Halaman ini khusus <strong>Administrator</strong>. Arsip backup berisi salinan lengkap tabel database dan seluruh berkas dokumen di penyimpanan server. Simpan file backup di lokasi yang aman.
        </VAlert>

        <VRow>
          <!-- BAGIAN EXPORT / UNDUH BACKUP -->
          <VCol
            cols="12"
            md="6"
          >
            <VCard
              variant="outlined"
              class="h-100"
            >
              <VCardItem>
                <template #prepend>
                  <VAvatar
                    color="primary"
                    variant="tonal"
                    rounded
                  >
                    <VIcon icon="tabler-database-export" />
                  </VAvatar>
                </template>
                <VCardTitle>Ekspor / Unduh Backup</VCardTitle>
                <VCardSubtitle>Unduh paket arsip .zip lengkap</VCardSubtitle>
              </VCardItem>

              <VDivider />

              <VCardText>
                <p class="text-body-2 text-medium-emphasis mb-4">
                  Sistem akan mengemas seluruh tabel master &amp; transaksi (pengguna, unit, grup, jenis naskah, template, penomoran, pengajuan, verifikasi, dokumen terbit, notifikasi) beserta seluruh file dokumen Word/PDF ke dalam satu arsip <code>.zip</code>.
                </p>

                <VBtn
                  color="primary"
                  block
                  :loading="exporting"
                  :disabled="restoring"
                  prepend-icon="tabler-download"
                  @click="handleExport"
                >
                  Unduh Backup (.zip)
                </VBtn>
              </VCardText>
            </VCard>
          </VCol>

          <!-- BAGIAN RESTORE BACKUP -->
          <VCol
            cols="12"
            md="6"
          >
            <VCard
              variant="outlined"
              class="h-100"
            >
              <VCardItem>
                <template #prepend>
                  <VAvatar
                    color="error"
                    variant="tonal"
                    rounded
                  >
                    <VIcon icon="tabler-database-import" />
                  </VAvatar>
                </template>
                <VCardTitle>Pulihkan Data (Restore)</VCardTitle>
                <VCardSubtitle>Unggah file arsip .zip hasil ekspor</VCardSubtitle>
              </VCardItem>

              <VDivider />

              <VCardText>
                <p class="text-body-2 text-medium-emphasis mb-4">
                  Pemulihan akan memperbarui/menambahkan baris database dan mengekstrak ulang berkas dokumen dari arsip backup <code>.zip</code> (maksimal 200 MB).
                </p>

                <VForm
                  ref="refRestoreForm"
                  validate-on="submit lazy"
                  @submit.prevent="handleRestore"
                >
                  <VFileInput
                    v-model="backupFile"
                    label="Pilih File Arsip Backup (.zip)*"
                    accept=".zip,application/zip,application/x-zip-compressed"
                    prepend-icon=""
                    prepend-inner-icon="tabler-file-zip"
                    show-size
                    chips
                    density="compact"
                    class="mb-4"
                    :disabled="restoring || exporting"
                    :rules="[requiredValidator]"
                  />

                  <VBtn
                    type="submit"
                    color="error"
                    variant="tonal"
                    block
                    :loading="restoring"
                    :disabled="exporting"
                    prepend-icon="tabler-restore"
                  >
                    Pulihkan Backup
                  </VBtn>
                </VForm>
              </VCardText>
            </VCard>
          </VCol>
        </VRow>

        <!-- HASIL PEMULIHAN TERAKHIR -->
        <VCard
          v-if="lastRestoreResult"
          variant="outlined"
          class="mt-6"
        >
          <VCardItem>
            <template #prepend>
              <VAvatar
                color="success"
                variant="tonal"
                rounded
              >
                <VIcon icon="tabler-circle-check" />
              </VAvatar>
            </template>
            <VCardTitle>Ringkasan Pemulihan Backup</VCardTitle>
            <VCardSubtitle>
              Total berkas dokumen dipulihkan: <strong>{{ lastRestoreResult.files_restored ?? 0 }}</strong> file
            </VCardSubtitle>
          </VCardItem>

          <VDivider />

          <VCardText>
            <VRow dense>
              <VCol
                v-for="entry in restoredTableEntries"
                :key="entry.table"
                cols="12"
                sm="6"
                md="4"
                lg="3"
              >
                <div class="d-flex justify-space-between align-center pa-2 border rounded text-body-2">
                  <span class="text-medium-emphasis text-truncate me-2">{{ entry.table }}</span>
                  <VChip
                    size="x-small"
                    :color="entry.count > 0 ? 'success' : 'secondary'"
                    variant="tonal"
                  >
                    {{ entry.count }} baris
                  </VChip>
                </div>
              </VCol>
            </VRow>
          </VCardText>
        </VCard>
      </VCardText>
    </VCard>
  </div>
</template>

<script setup>
import { isAdmin } from '@/utils/utils'
import Swal from 'sweetalert2'

definePage({
  meta: {
    roles: ['ADMIN'],
  },
})

const store = useVuex()
const router = useRouter()
const refRestoreForm = ref(null)
const backupFile = ref(null)

const exporting = computed(() => store.state.backup?.loading?.exporting || false)
const restoring = computed(() => store.state.backup?.loading?.restoring || false)
const lastRestoreResult = computed(() => store.state.backup?.lastRestoreResult || null)

const restoredTableEntries = computed(() => {
  const tables = lastRestoreResult.value?.restored_tables || {}

  return Object.entries(tables).map(([table, count]) => ({
    table,
    count,
  }))
})

const handleExport = async () => {
  const confirm = await Swal.fire({
    title: 'Unduh Backup Lengkap?',
    text: 'Sistem akan membuat arsip .zip berisi seluruh data database dan dokumen server.',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Ya, Unduh Backup',
    cancelButtonText: 'Batal',
  })

  if (!confirm.isConfirmed) return

  await store.dispatch('backup/ExportBackup')
}

const handleRestore = async () => {
  const validResult = await refRestoreForm.value?.validate()
  if (!validResult?.valid) return

  const file = Array.isArray(backupFile.value) ? backupFile.value[0] : backupFile.value
  if (!file) return

  const confirm = await Swal.fire({
    title: 'Pulihkan Data dari Backup?',
    text: `Arsip "${file.name}" akan menimpa/memperbarui data database dan berkas dokumen di server. Pastikan Anda sudah memiliki backup terbaru sebelum melanjutkan.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#d33',
    confirmButtonText: 'Ya, Pulihkan Sekarang',
    cancelButtonText: 'Batal',
  })

  if (!confirm.isConfirmed) return

  const result = await store.dispatch('backup/RestoreBackup', file)
  if (result) {
    backupFile.value = null
    refRestoreForm.value?.resetValidation()
  }
}

onMounted(() => {
  if (!isAdmin()) return router.replace('/403')
  store.commit('backup/SET_RESTORE_RESULT', null)
})
</script>
