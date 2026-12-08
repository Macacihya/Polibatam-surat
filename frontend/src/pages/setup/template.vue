<template>
  <div>
    <!-- Header Card -->
    <VCard
      title="Master Template Surat"
      subtitle="Kelola template dokumen SK (.docx) dan field isian dinamis untuk pengajuan surat"
      class="mb-6"
    >
      <VCardText>
        <VAlert
          variant="tonal"
          color="info"
          icon="tabler-template"
          class="mb-4"
        >
          Template yang berstatus <strong>Aktif</strong> akan otomatis muncul sebagai pilihan format baku saat pegawai atau dosen membuat Pengajuan SK baru. Sistem akan secara otomatis meng-generate borang Word resmi (.docx) sesuai isian field dinamis ketika verifikasi selesai.
        </VAlert>

        <div class="d-flex align-center justify-space-between flex-wrap gap-4">
          <div class="d-flex align-center gap-3 flex-wrap">
            <div style="inline-size: 18rem;">
              <AppTextField
                v-model="search"
                density="compact"
                placeholder="Cari kode atau judul template..."
                prepend-inner-icon="tabler-search"
                clearable
                @update:model-value="onFilterChange"
              />
            </div>
            <div style="inline-size: 14rem;">
              <AppSelect
                v-model="selectedType"
                density="compact"
                placeholder="Semua Jenis Surat"
                :items="['Semua', 'SK Non-Honor', 'SK Honor', 'Perdir', 'Surat Tugas']"
                clearable
                @update:model-value="onFilterChange"
              />
            </div>
          </div>

          <VBtn
            v-if="isAdmin()"
            color="primary"
            prepend-icon="tabler-plus"
            @click="openCreateDialog"
          >
            Tambah Template
          </VBtn>
        </div>
      </VCardText>

      <VDivider />

      <!-- Template Data Table -->
      <VCardText class="px-0 pt-0">
        <VDataTable
          :headers="headers"
          :items="templates"
          :loading="loading"
          class="text-no-wrap"
        >
          <!-- Kode -->
          <template #item.code="{ item }">
            <VChip
              color="primary"
              variant="tonal"
              size="small"
              class="font-weight-medium"
            >
              {{ item.code }}
            </VChip>
          </template>

          <!-- Judul & Tipe -->
          <template #item.title="{ item }">
            <div>
              <div class="font-weight-medium text-body-1">
                {{ item.title }}
              </div>
              <div class="text-caption text-medium-emphasis">
                {{ item.type }}
              </div>
            </div>
          </template>

          <!-- Schema Fields -->
          <template #item.schema_fields="{ item }">
            <div class="d-flex align-center gap-2">
              <VChip
                color="info"
                variant="outlined"
                size="small"
              >
                {{ (item.schema_fields || []).length }} Field Dinamis
              </VChip>
              <VBtn
                icon="tabler-info-circle"
                variant="text"
                size="x-small"
                color="info"
                @click="openPreviewDialog(item)"
              >
                <VTooltip activator="parent" location="top">
                  Lihat Field Form
                </VTooltip>
              </VBtn>
            </div>
          </template>

          <!-- Filepath -->
          <template #item.filepath="{ item }">
            <a
              v-if="item.filepath"
              :href="item.filepath"
              target="_blank"
              class="d-flex align-center text-primary text-caption font-weight-medium"
            >
              <VIcon
                icon="tabler-file-text"
                size="16"
                class="me-1"
              />
              Unduh .docx
            </a>
            <span
              v-else
              class="text-caption text-disabled"
            >
              Tidak ada berkas
            </span>
          </template>

          <!-- Status Aktif Switch -->
          <template #item.is_active="{ item }">
            <VSwitch
              :model-value="item.is_active"
              :disabled="!isAdmin()"
              color="success"
              density="compact"
              hide-details
              @update:model-value="(val) => onToggleStatus(item.id, val)"
            />
          </template>

          <!-- Aksi -->
          <template #item.actions="{ item }">
            <div
              v-if="isAdmin()"
              class="d-flex align-center gap-1"
            >
              <IconBtn
                size="small"
                color="primary"
                @click="openEditDialog(item)"
              >
                <VIcon icon="tabler-pencil" />
                <VTooltip activator="parent" location="top">Edit Template</VTooltip>
              </IconBtn>

              <IconBtn
                size="small"
                color="error"
                @click="onDelete(item)"
              >
                <VIcon icon="tabler-trash" />
                <VTooltip activator="parent" location="top">Hapus Template</VTooltip>
              </IconBtn>
            </div>
          </template>

          <template #no-data>
            <div class="text-center py-6 text-disabled">
              Belum ada template surat yang ditambahkan.
            </div>
          </template>
        </VDataTable>
      </VCardText>
    </VCard>

    <!-- Dialog: Tambah / Edit Template -->
    <VDialog
      v-model="dialog"
      max-width="700px"
      persistent
    >
      <VCard :title="isEdit ? 'Edit Template Surat' : 'Tambah Master Template Baru'">
        <VCardText>
          <VForm
            ref="refForm"
            @submit.prevent="saveTemplate"
          >
            <VRow>
              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model="formData.code"
                  label="Kode Template*"
                  placeholder="Contoh: SK-PANITIA-2026"
                  :disabled="isEdit"
                  :rules="[requiredValidator]"
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <AppSelect
                  v-model="formData.type"
                  label="Jenis Surat*"
                  placeholder="Pilih Jenis"
                  :items="['SK Non-Honor', 'SK Honor', 'Perdir', 'Surat Tugas']"
                  :rules="[requiredValidator]"
                />
              </VCol>

              <VCol cols="12">
                <AppTextField
                  v-model="formData.title"
                  label="Judul Template*"
                  placeholder="Contoh: SK Pengangkatan Panitia Pelaksana Kegiatan"
                  :rules="[requiredValidator]"
                />
              </VCol>

              <VCol cols="12">
                <AppTextarea
                  v-model="formData.description"
                  label="Deskripsi / Keterangan Template"
                  placeholder="Keterangan peruntukan template SK ini..."
                  rows="2"
                />
              </VCol>

              <VCol cols="12">
                <VFileInput
                  v-model="selectedFile"
                  label="Unggah Berkas Template Word (.docx)*"
                  accept=".docx"
                  prepend-icon=""
                  prepend-inner-icon="tabler-upload"
                  density="compact"
                  :rules="isEdit ? [] : [requiredValidator]"
                  :messages="isEdit ? 'Kosongkan jika tidak ingin mengganti berkas docx' : 'File .docx berisi tag variabel seperti {nama_kegiatan}'"
                />
              </VCol>

              <!-- Dynamic Schema Fields Config -->
              <VCol cols="12">
                <div class="d-flex align-center justify-space-between mb-2">
                  <span class="text-subtitle-2 font-weight-bold">
                    Field Formulir Dinamis (Schema Fields)
                  </span>
                  <VBtn
                    variant="tonal"
                    size="small"
                    prepend-icon="tabler-plus"
                    @click="addField"
                  >
                    Tambah Field
                  </VBtn>
                </div>

                <div
                  v-if="!formData.schema_fields.length"
                  class="text-caption text-disabled border rounded p-3 text-center"
                >
                  Belum ada field khusus. Tambahkan field form yang perlu diisi pengusul (contoh: nama kegiatan, tanggal, dll).
                </div>

                <div
                  v-for="(field, index) in formData.schema_fields"
                  :key="index"
                  class="border rounded p-3 mb-2 bg-var-theme-background"
                >
                  <div class="d-flex align-center justify-space-between mb-2">
                    <span class="text-caption font-weight-medium">Field #{{ index + 1 }}</span>
                    <IconBtn
                      size="x-small"
                      color="error"
                      @click="removeField(index)"
                    >
                      <VIcon icon="tabler-x" />
                    </IconBtn>
                  </div>

                  <VRow density="compact">
                    <VCol
                      cols="12"
                      md="4"
                    >
                      <AppTextField
                        v-model="field.key"
                        label="Kunci / Key (Variabel)*"
                        placeholder="contoh: nama_kegiatan"
                        density="compact"
                      />
                    </VCol>
                    <VCol
                      cols="12"
                      md="4"
                    >
                      <AppTextField
                        v-model="field.label"
                        label="Label Tampilan*"
                        placeholder="contoh: Nama Kegiatan"
                        density="compact"
                      />
                    </VCol>
                    <VCol
                      cols="12"
                      md="4"
                    >
                      <AppSelect
                        v-model="field.type"
                        label="Tipe Input"
                        :items="[
                          { title: 'Teks Pendek', value: 'text' },
                          { title: 'Paragraf / Textarea', value: 'textarea' },
                          { title: 'Tabel Anggota (List)', value: 'table_list' },
                        ]"
                        density="compact"
                      />
                    </VCol>
                    <VCol cols="12">
                      <AppTextField
                        v-model="field.placeholder"
                        label="Teks Petunjuk (Placeholder)"
                        placeholder="contoh: Masukkan nama kegiatan..."
                        density="compact"
                      />
                    </VCol>
                  </VRow>
                </div>
              </VCol>
            </VRow>
          </VForm>
        </VCardText>

        <VCardActions class="justify-end gap-2">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="dialog = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="primary"
            :loading="actionLoading"
            @click="saveTemplate"
          >
            {{ isEdit ? 'Simpan Perubahan' : 'Buat Template' }}
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>

    <!-- Dialog: Preview Schema Fields -->
    <VDialog
      v-model="previewDialog"
      max-width="600px"
    >
      <VCard
        v-if="selectedPreview"
        :title="`Preview Field: ${selectedPreview.title}`"
        :subtitle="`Kode: ${selectedPreview.code} · ${selectedPreview.type}`"
      >
        <VCardText>
          <div class="mb-4 text-caption text-medium-emphasis">
            Field-field di bawah ini akan digenerate otomatis ke formulir pengajuan saat pengusul memilih template ini:
          </div>

          <VList
            lines="two"
            class="border rounded"
          >
            <VListItem
              v-for="(field, i) in (selectedPreview.schema_fields || [])"
              :key="i"
              class="border-b"
            >
              <template #prepend>
                <VAvatar
                  color="primary"
                  variant="tonal"
                  size="32"
                >
                  <VIcon
                    :icon="field.type === 'textarea' ? 'tabler-file-description' : field.type === 'table_list' ? 'tabler-table' : 'tabler-forms'"
                    size="18"
                  />
                </VAvatar>
              </template>

              <VListItemTitle class="font-weight-medium">
                {{ field.label }} <code class="text-caption text-primary">({ { field.key } })</code>
              </VListItemTitle>
              <VListItemSubtitle>
                Tipe: <strong>{{ field.type }}</strong> · {{ field.placeholder || 'Tanpa placeholder' }}
              </VListItemSubtitle>
            </VListItem>
          </VList>
        </VCardText>

        <VCardActions class="justify-end">
          <VBtn
            variant="tonal"
            @click="previewDialog = false"
          >
            Tutup
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useStore } from 'vuex'

const store = useStore()
const router = useRouter()

const search = ref('')
const selectedType = ref('Semua')

const headers = [
  { title: 'Kode', key: 'code', sortable: true },
  { title: 'Judul & Tipe', key: 'title', sortable: true },
  { title: 'Field Dinamis', key: 'schema_fields', sortable: false },
  { title: 'Berkas .docx', key: 'filepath', sortable: false },
  { title: 'Status Aktif', key: 'is_active', sortable: true },
  { title: 'Aksi', key: 'actions', sortable: false, align: 'end' },
]

const loading = computed(() => store.state.template?.loading?.templates || false)
const actionLoading = computed(() => store.state.template?.loading?.action || false)
const templates = computed(() => store.state.template?.templates || [])

const refetch = () => {
  store.dispatch('template/GetTemplates', {
    search: search.value || undefined,
    type: selectedType.value && selectedType.value !== 'Semua' ? selectedType.value : undefined,
  })
}

const onFilterChange = () => {
  refetch()
}

onMounted(() => {
  if (!isAdmin()) return router.replace('/403')
  refetch()
})

// Toggle Status
const onToggleStatus = (id, is_active) => {
  store.dispatch('template/ToggleStatus', { id, is_active })
}

// Dialog Create/Edit
const dialog = ref(false)
const isEdit = ref(false)
const editId = ref(null)
const selectedFile = ref(null)
const refForm = ref(null)

const formData = ref({
  code: '',
  title: '',
  type: 'SK Non-Honor',
  description: '',
  schema_fields: [],
})

const addField = () => {
  formData.value.schema_fields.push({
    key: '',
    label: '',
    type: 'text',
    placeholder: '',
    required: true,
  })
}

const removeField = index => {
  formData.value.schema_fields.splice(index, 1)
}

const openCreateDialog = () => {
  isEdit.value = false
  editId.value = null
  selectedFile.value = null
  formData.value = {
    code: '',
    title: '',
    type: 'SK Non-Honor',
    description: '',
    schema_fields: [
      { key: 'nama_kegiatan', label: 'Nama Acara / Kegiatan', type: 'text', placeholder: 'Contoh: Pelatihan AI 2026', required: true },
      { key: 'tempat_kegiatan', label: 'Tempat / Lokasi', type: 'text', placeholder: 'Contoh: Gedung Utama Polibatam', required: true },
      { key: 'tanggal_kegiatan', label: 'Tanggal Pelaksanaan', type: 'text', placeholder: 'Contoh: 20-22 Desember 2026', required: true },
    ],
  }
  dialog.value = true
}

const openEditDialog = item => {
  isEdit.value = true
  editId.value = item.id
  selectedFile.value = null
  formData.value = {
    code: item.code,
    title: item.title,
    type: item.type,
    description: item.description || '',
    schema_fields: JSON.parse(JSON.stringify(item.schema_fields || [])),
  }
  dialog.value = true
}

const saveTemplate = async () => {
  const isValid = await refForm.value?.validate()
  if (!isValid?.valid) return

  const payload = new FormData()
  payload.append('title', formData.value.title)
  payload.append('type', formData.value.type)
  payload.append('description', formData.value.description)
  payload.append('schema_fields', JSON.stringify(formData.value.schema_fields))

  if (selectedFile.value) {
    const file = Array.isArray(selectedFile.value) ? selectedFile.value[0] : selectedFile.value
    payload.append('file', file)
  }

  let success = false
  if (isEdit.value) {
    success = await store.dispatch('template/UpdateTemplate', {
      id: editId.value,
      formData: payload,
    })
  } else {
    payload.append('code', formData.value.code)
    success = await store.dispatch('template/CreateTemplate', payload)
  }

  if (success) {
    dialog.value = false
  }
}

// Delete
const onDelete = async item => {
  if (confirm(`Apakah Anda yakin ingin menghapus template "${item.title}"?`)) {
    await store.dispatch('template/DeleteTemplate', item.id)
  }
}

// Preview Dialog
const previewDialog = ref(false)
const selectedPreview = ref(null)

const openPreviewDialog = item => {
  selectedPreview.value = item
  previewDialog.value = true
}
</script>

<style scoped>
.bg-var-theme-background {
  background-color: rgba(var(--v-theme-surface-variant), 0.15);
}
</style>
