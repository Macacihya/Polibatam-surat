<template>
  <VForm
    ref="ref_form"
    validate-on="submit lazy"
    @submit.prevent="() => {}"
  >
    <VCard
      :loading="loading"
      class="overflow-visible"
      flat
    >
      <!-- HEADER AKSI -->
      <div class="sticky-header bg-background border-b">
        <VCardText class="d-flex justify-space-between align-center flex-wrap gap-3">
          <div>
            <VCardTitle class="d-flex align-center gap-2">
              <span>Form Pengajuan SK</span>
              <VChip
                v-if="status"
                size="small"
                :color="statusColor"
                variant="tonal"
              >
                {{ statusText }}
              </VChip>
            </VCardTitle>
            <VCardSubtitle>
              Pengajuan Surat Keputusan terintegrasi editor naskah Word Politeknik Negeri Batam
            </VCardSubtitle>
          </div>
          <div class="d-flex flex-row-reverse gap-3 flex-wrap align-center">
            <template v-if="!isReadonlyMode">
              <VBtn
                color="primary"
                :loading="loading"
                @click="onPosted"
              >
                <VIcon
                  icon="tabler-send"
                  start
                />           
                Ajukan
              </VBtn>
              <VBtn
                variant="outlined"
                color="primary"
                :loading="loading"
                @click="handleSubmit"
              >
                <VIcon
                  icon="tabler-device-floppy"
                  start
                />           
                {{ submission_id ? 'Simpan Perubahan' : 'Simpan Sebagai Draft' }}
              </VBtn>
            </template>
            <VBtn
              variant="tonal"
              @click="handleClose"
            >
              <VIcon
                icon="tabler-arrow-left"
                start
              />
              Kembali
            </VBtn>
          </div>
        </VCardText>
      </div>

      <VCardText class="pt-6">
        <!-- BANNER PERLU REVISI (MASIH BISA DIEDIT & DIAJUKAN ULANG) -->
        <VAlert
          v-if="status === 'REVISION'"
          type="warning"
          variant="tonal"
          prominent
          class="mb-6"
          closable
        >
          <template #title>
            <div class="font-weight-bold">
              Pengajuan Perlu Revisi dari Verifikator
            </div>
          </template>
          <div
            v-if="rejectRemarks"
            class="text-body-2 mt-1"
          >
            <strong>Catatan Revisi:</strong> {{ rejectRemarks }}
          </div>
          <div class="text-caption mt-2">
            Silakan perbaiki naskah dokumen Word atau informasi pengajuan di bawah ini, lalu klik tombol <strong>Ajukan</strong> untuk verifikasi ulang.
          </div>
        </VAlert>

        <!-- BANNER STATUS DITOLAK PERMANEN (READ ONLY) -->
        <VAlert
          v-else-if="status === 'REJECTED'"
          type="error"
          variant="tonal"
          prominent
          class="mb-6"
        >
          <template #title>
            <div class="font-weight-bold">
              Pengajuan Ditolak Permanen oleh Verifikator (Hanya Baca)
            </div>
          </template>
          <div
            v-if="rejectRemarks"
            class="text-body-2 mt-1"
          >
            <strong>Alasan Penolakan:</strong> {{ rejectRemarks }}
          </div>
          <div class="text-caption mt-2">
            Pengajuan yang sudah ditolak permanen tidak dapat diubah atau diajukan ulang.
          </div>
        </VAlert>

        <!-- BANNER STATUS POSTED/APPROVED/PUBLISHED (READ ONLY) -->
        <VAlert
          v-else-if="isReadonlyMode"
          type="info"
          variant="tonal"
          class="mb-6"
        >
          <div class="font-weight-medium">
            Pengajuan ini sedang dalam tahap verifikasi atau telah disetujui (Status: {{ statusText }}). Form dibuka dalam mode hanya baca.
          </div>
        </VAlert>

        <!-- INFORMASI UTAMA PENGAJUAN -->
        <VCard
          variant="outlined"
          class="pa-4 mb-6"
        >
          <div class="text-subtitle-1 font-weight-bold mb-3 d-flex align-center gap-2">
            <VIcon icon="tabler-file-description" />
            <span>Informasi Pokok Pengajuan</span>
          </div>

          <VRow>
            <VCol
              cols="12"
              md="6"
            >
              <AppTextField
                v-model="title"
                label="Judul Surat Menetapkan/Peraturan*"
                placeholder="Misal: Penetapan Panitia Kuliah Umum Jurusan Informatika Semester Genap 2026/2027"
                :rules="[requiredValidator]"
                :disabled="isReadonlyMode"
              />
            </VCol>

            <VCol
              cols="12"
              md="3"
            >
              <AppSelect
                v-model="type"
                label="Jenis Surat*"
                :items="documentTypeOptions"
                placeholder="Pilih jenis surat"
                :rules="[requiredValidator]"
                :disabled="isReadonlyMode"
              />
            </VCol>

            <VCol
              cols="12"
              md="3"
            >
              <AppDateTimePicker
                v-model="pickup_plan"
                label="Tanggal Terbit SK*"
                placeholder="YYYY-MM-DD"
                :rules="[requiredValidator]"
                :disabled="isReadonlyMode"
              />
            </VCol>

            <VCol
              cols="12"
              md="6"
            >
              <VSwitch
                v-model="is_attachment"
                :disabled="isReadonlyMode"
                :label="`Apakah ada lampiran berkas pendukung? (${is_attachment ? 'Ya' : 'Tidak'})`"
              />
            </VCol>

            <VCol
              v-if="is_attachment || existing_attachments.length > 0"
              cols="12"
              md="6"
            >
              <VFileInput
                v-model="filepath_attachment"
                multiple
                chips
                counter
                show-size
                label="Unggah Berkas Lampiran Pendukung (Bisa Pilih Lebih dari 1)"
                accept=".pdf,.zip,.rar,.doc,.docx,.jpg,.jpeg,.png"
                prepend-icon="tabler-paperclip"
                :disabled="isReadonlyMode"
                :messages="submission_id ? 'Pilih file baru untuk menambah lampiran pendukung' : 'Dapat memilih lebih dari satu berkas lampiran'"
              />

              <!-- Daftar Lampiran Tersimpan Saat Edit (FR-12) -->
              <div
                v-if="existing_attachments.length > 0"
                class="mt-3 border rounded pa-3 bg-var-theme-background"
              >
                <div class="text-caption font-weight-semibold text-medium-emphasis mb-2">
                  Lampiran Tersimpan ({{ existing_attachments.length }} berkas):
                </div>
                <div class="d-flex flex-column gap-2">
                  <div
                    v-for="(att, idx) in existing_attachments"
                    :key="att.id || `${att.filepath}-${idx}`"
                    class="d-flex align-center justify-space-between gap-2 pa-2 rounded border bg-surface"
                  >
                    <a
                      href="#"
                      class="d-flex align-center gap-2 text-primary text-body-2 text-truncate"
                      @click.prevent="openRepositoryFile(att.filepath)"
                    >
                      <VIcon
                        icon="tabler-file"
                        size="16"
                      />
                      <span class="text-truncate">{{ att.filename || att.filepath }}</span>
                    </a>
                    <div class="d-flex align-center gap-1 flex-shrink-0">
                      <IconBtn
                        size="x-small"
                        color="primary"
                        aria-label="Unduh lampiran"
                        @click="openRepositoryFile(att.filepath)"
                      >
                        <VIcon
                          icon="tabler-download"
                          size="16"
                        />
                      </IconBtn>
                      <IconBtn
                        v-if="!isReadonlyMode"
                        size="x-small"
                        color="error"
                        aria-label="Hapus lampiran"
                        @click="removeExistingAttachment(idx)"
                      >
                        <VIcon
                          icon="tabler-trash"
                          size="16"
                        />
                      </IconBtn>
                    </div>
                  </div>
                </div>
              </div>
            </VCol>
          </VRow>
        </VCard>

        <!-- PILIHAN SUMBER DOKUMEN & WORKSPACE WORD EDITOR -->
        <VCard
          variant="outlined"
          class="pa-4 mb-6"
        >
          <div class="d-flex align-center justify-space-between flex-wrap gap-2 mb-4">
            <div class="d-flex align-center gap-2">
              <VIcon
                icon="tabler-file-word"
                color="primary"
                size="24"
              />
              <span class="text-h6 font-weight-bold">Penyusun Naskah Dokumen Surat (Word Editor)</span>
            </div>

            <!-- TABS PILIHAN SUMBER DOKUMEN -->
            <VTabs
              v-if="!isReadonlyMode"
              v-model="documentSourceTab"
              density="compact"
              color="primary"
              @update:model-value="onChangeDocumentSource"
            >
              <VTab value="TEMPLATE">
                <VIcon
                  icon="tabler-template"
                  size="18"
                  class="me-1"
                />
                Master Template
              </VTab>
              <VTab value="UPLOAD">
                <VIcon
                  icon="tabler-upload"
                  size="18"
                  class="me-1"
                />
                Unggah File .docx
              </VTab>
              <VTab value="BLANK">
                <VIcon
                  icon="tabler-file"
                  size="18"
                  class="me-1"
                />
                Dokumen Kosong
              </VTab>
            </VTabs>
          </div>

          <!-- OPSI 1: PILIH MASTER TEMPLATE -->
          <div
            v-if="documentSourceTab === 'TEMPLATE' && !isReadonlyMode"
            class="bg-grey-50 rounded pa-4 mb-4 border"
          >
            <div class="d-flex align-center justify-space-between gap-3 flex-wrap">
              <div
                class="flex-grow-1"
                style="max-width: 650px;"
              >
                <AppSelect
                  v-model="selectedTemplateId"
                  label="Pilih Master Template SK Resmi"
                  placeholder="-- Pilih format template baku (misal: SK Pengangkatan Panitia) --"
                  :items="templateOptions"
                  item-title="title"
                  item-value="value"
                  clearable
                  :loading="templateLoading"
                  @update:model-value="onSelectTemplate"
                />
              </div>
              <div
                v-if="selectedTemplateId"
                class="d-flex align-center gap-2"
              >
                <VBtn
                  variant="tonal"
                  color="primary"
                  size="small"
                  :loading="loadingContent"
                  @click="reloadCurrentTemplate"
                >
                  <VIcon
                    icon="tabler-refresh"
                    start
                    size="16"
                  />
                  Muat Ulang Template
                </VBtn>
              </div>
            </div>

            <!-- Chip Shortcut Template Cepat -->
            <div
              v-if="templateOptions && templateOptions.length"
              class="d-flex align-center gap-2 mt-3 flex-wrap"
            >
              <span class="text-caption font-weight-medium text-medium-emphasis">Pilihan Cepat:</span>
              <VChip
                v-for="tpl in templateOptions"
                :key="tpl.value"
                size="small"
                :color="selectedTemplateId === tpl.value ? 'primary' : 'default'"
                :variant="selectedTemplateId === tpl.value ? 'flat' : 'outlined'"
                class="cursor-pointer"
                @click="onSelectTemplate(tpl.value)"
              >
                <VIcon
                  icon="tabler-template"
                  start
                  size="14"
                />
                {{ tpl.title }}
              </VChip>
            </div>
          </div>

          <!-- FORM DINAMIS VARIABEL TEMPLATE (schema_fields dari Setup Template) -->
          <div
            v-if="documentSourceTab === 'TEMPLATE' && activeTemplateFields.length > 0"
            class="rounded pa-4 mb-4 border bg-var-theme-background"
          >
            <div class="d-flex align-center justify-space-between flex-wrap gap-2 mb-3">
              <div>
                <div class="text-subtitle-2 font-weight-bold d-flex align-center gap-2">
                  <VIcon
                    icon="tabler-forms"
                    color="primary"
                    size="18"
                  />
                  <span>Isian Variabel Template ({{ activeTemplateFields.length }} field)</span>
                </div>
                <div class="text-caption text-medium-emphasis">
                  Isi nilai variabel template di bawah ini untuk otomatis menggantikan placeholder pada naskah Word.
                </div>
              </div>
              <VBtn
                v-if="!isReadonlyMode"
                size="small"
                variant="tonal"
                color="primary"
                prepend-icon="tabler-wand"
                @click="applyTemplateVariablesToEditor"
              >
                Terapkan ke Naskah Word
              </VBtn>
            </div>

            <VRow density="comfortable">
              <VCol
                v-for="field in activeTemplateFields"
                :key="field.key"
                cols="12"
                :md="field.type === 'text' ? 6 : 12"
              >
                <AppTextarea
                  v-if="field.type === 'textarea'"
                  :model-value="template_values[field.key] ?? ''"
                  :label="`${field.label || field.key}${field.required !== false ? '*' : ''}`"
                  :placeholder="field.placeholder || ''"
                  :rules="field.required !== false ? [requiredValidator] : []"
                  :disabled="isReadonlyMode"
                  rows="3"
                  @update:model-value="val => updateTemplateField(field.key, val)"
                />

                <div
                  v-else-if="field.type === 'table_list'"
                  class="border rounded pa-3 bg-surface"
                >
                  <div class="d-flex align-center justify-space-between mb-2">
                    <span class="text-body-2 font-weight-medium">
                      {{ field.label || field.key }}{{ field.required !== false ? '*' : '' }}
                    </span>
                    <VBtn
                      v-if="!isReadonlyMode"
                      size="x-small"
                      variant="tonal"
                      color="primary"
                      prepend-icon="tabler-plus"
                      @click="addTableListRow(field.key)"
                    >
                      Tambah Baris
                    </VBtn>
                  </div>

                  <div
                    v-for="(rowVal, rIdx) in getTableListRows(field.key)"
                    :key="`${field.key}-${rIdx}`"
                    class="d-flex align-center gap-2 mb-2"
                  >
                    <AppTextField
                      :model-value="rowVal"
                      :placeholder="field.placeholder || `Baris ${rIdx + 1}`"
                      density="compact"
                      :disabled="isReadonlyMode"
                      @update:model-value="val => updateTableListRow(field.key, rIdx, val)"
                    />
                    <IconBtn
                      v-if="!isReadonlyMode && getTableListRows(field.key).length > 1"
                      size="x-small"
                      color="error"
                      aria-label="Hapus baris"
                      @click="removeTableListRow(field.key, rIdx)"
                    >
                      <VIcon
                        icon="tabler-trash"
                        size="16"
                      />
                    </IconBtn>
                  </div>
                </div>

                <AppTextField
                  v-else
                  :model-value="template_values[field.key] ?? ''"
                  :label="`${field.label || field.key}${field.required !== false ? '*' : ''}`"
                  :placeholder="field.placeholder || ''"
                  :rules="field.required !== false ? [requiredValidator] : []"
                  :disabled="isReadonlyMode"
                  @update:model-value="val => updateTemplateField(field.key, val)"
                />
              </VCol>
            </VRow>
          </div>

          <!-- OPSI 2: UNGGAH BERKAS WORD DARI KOMPUTER -->
          <div
            v-else-if="documentSourceTab === 'UPLOAD' && !isReadonlyMode"
            class="bg-grey-50 rounded pa-4 mb-4 border"
          >
            <div class="d-flex align-center gap-4 flex-wrap">
              <div
                class="flex-grow-1"
                style="max-width: 650px;"
              >
                <VFileInput
                  v-model="uploadedDocxFile"
                  label="Pilih Berkas Naskah Dokumen (.docx)"
                  accept=".docx"
                  prepend-icon="tabler-file-upload"
                  :loading="uploadingDocx"
                  placeholder="Pilih berkas Word dari komputer Anda..."
                  messages="Format harus berkas Microsoft Word (.docx). Konten akan langsung dikonversi ke kanvas editor di bawah."
                  @update:model-value="handleUploadDocxFile"
                />
              </div>
              <div
                v-if="filepath"
                class="d-flex align-center gap-2"
              >
                <VChip
                  color="success"
                  variant="tonal"
                  size="small"
                >
                  <VIcon
                    icon="tabler-check"
                    start
                    size="14"
                  />
                  Berkas Word Terunggah
                </VChip>
              </div>
            </div>
          </div>

          <!-- OPSI 3: DOKUMEN KOSONG -->
          <div
            v-else-if="documentSourceTab === 'BLANK' && !isReadonlyMode"
            class="bg-grey-50 rounded pa-3 mb-4 border d-flex align-center justify-space-between"
          >
            <span class="text-caption text-medium-emphasis">
              Anda sedang mengedit naskah dokumen dari lembar kerja kosong. Silakan gunakan format penulisan SK resmi di bawah ini.
            </span>
            <VBtn
              variant="text"
              color="secondary"
              size="small"
              @click="resetToDefaultBlank"
            >
              Reset Format Standar
            </VBtn>
          </div>

          <!-- TAMPILAN KANVAS A4 WORD EDITOR -->
          <WordDocumentEditor
            v-model="editor_content"
            :filepath="filepath"
            :readonly="isReadonlyMode"
            @download="handleDownloadDocx"
          />
        </VCard>

        <!-- DISTRIBUSI PENGAJUAN (PEGAWAI, UNIT, GROUP) -->
        <VCard
          variant="outlined"
          class="pa-4 mb-6"
        >
          <div class="text-subtitle-1 font-weight-bold mb-3 d-flex align-center gap-2">
            <VIcon icon="tabler-users" />
            <span>Distribusi dan Penerima Surat Keputusan*</span>
          </div>
          <p class="text-caption text-medium-emphasis mb-4">
            Tentukan pihak penerima surat (pilih minimal salah satu: Pegawai, Unit Kerja, atau Kelompok Pegawai) sebagai dasar distribusi surat setelah disahkan:
          </p>

          <VExpansionPanels
            v-model="panel"
            multiple
          >
            <AppExpansionPanel
              :title="`Pilih Pegawai (${users?.length || 0})`"
              class="px-0"
            >
              <TableSelectUser
                v-model="users"
                :disabled="isReadonlyMode"
              />
            </AppExpansionPanel>
            
            <AppExpansionPanel
              :title="`Pilih Unit Kerja (${units?.length || 0})`"
              class="px-0"
            >
              <TableSelectUnit
                v-model="units"
                :disabled="isReadonlyMode"
              />
            </AppExpansionPanel> 
           
            <AppExpansionPanel
              :title="`Pilih Kelompok / Group (${groups?.length || 0})`"
              class="px-0"
            >
              <TableSelectGroup
                v-model="groups"
                :disabled="isReadonlyMode"
              />
            </AppExpansionPanel>
          </VExpansionPanels>
        </VCard>
      </VCardText>
    </VCard>
  </VForm>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useVuex } from '@/utils/vuex'
import { toast } from 'vue-sonner'
import WordDocumentEditor from '@/components/organisms/submission/WordDocumentEditor.vue'
import { openRepositoryFile } from '@/utils/utils'
import {
  applyTemplateValuesToHtml,
  initTemplateValues,
  normalizeSchemaFields,
} from '@/utils/templateVariables'

const store = useVuex()
const router = useRouter()
const route = useRoute()

const ref_form = ref()
const submission_id = ref(route.query.submission_id)
const panel = ref([0])

const documentSourceTab = ref('TEMPLATE')
const uploadedDocxFile = ref(null)
const uploadingDocx = ref(false)
const loadingContent = ref(false)

const handleClose = () => router.push('/submission')

// Readonly condition: hanya DRAFT dan REVISION yang dapat diedit; REJECTED bersifat read-only permanen
const isReadonlyMode = computed(() => {
  if (!submission_id.value) return false
  const s = store.state.submission.form.status
  
  return s && s !== 'DRAFT' && s !== 'REVISION'
})

const status = computed({
  get: () => store.state.submission.form.status,
  set: value => store.commit('submission/SET_FORM', { key: 'status', value }),
})

const rejectRemarks = computed(() => store.state.submission.form.reject_remarks || '')

const statusColor = computed(() => {
  switch (status.value) {
  case 'DRAFT': return 'secondary'
  case 'POSTED': return 'info'
  case 'REVISION': return 'warning'
  case 'APPROVED': return 'success'
  case 'PUBLISHED': return 'success'
  case 'REJECTED': return 'error'
  default: return 'primary'
  }
})

const statusText = computed(() => {
  switch (status.value) {
  case 'DRAFT': return 'Draf'
  case 'POSTED': return 'Menunggu Verifikasi'
  case 'REVISION': return 'Perlu Revisi'
  case 'APPROVED': return 'Disetujui'
  case 'PUBLISHED': return 'Diterbitkan'
  case 'REJECTED': return 'Ditolak'
  default: return status.value || 'Draf'
  }
})

const loading = computed(() => store.state.submission.loading.form || uploadingDocx.value || loadingContent.value)

const title = computed({
  get: () => store.state.submission.form.title,
  set: value => store.commit('submission/SET_FORM', { key: 'title', value }),
})

const type = computed({
  get: () => store.state.submission.form.type,
  set: value => store.commit('submission/SET_FORM', { key: 'type', value }),
})

const documentTypeOptions = computed(() => {
  const active = (store.state.documentType?.activeItems || [])
    .map(item => item.name)
    .filter(Boolean)

  const base = active.length > 0
    ? active
    : ['SK Honor', 'SK Non-Honor', 'Perdir', 'Surat Tugas', 'Surat Keputusan']

  if (type.value && !base.includes(type.value)) {
    return [...base, type.value]
  }

  return base
})

const pickup_plan = computed({
  get: () => store.state.submission.form.pickup_plan,
  set: value => store.commit('submission/SET_FORM', { key: 'pickup_plan', value }),
})

const is_attachment = computed({
  get: () => store.state.submission.form.is_attachment,
  set: value => store.commit('submission/SET_FORM', { key: 'is_attachment', value }),
})

const filepath_attachment = computed({
  get: () => store.state.submission.form.filepath_attachment,
  set: value => store.commit('submission/SET_FORM', { key: 'filepath_attachment', value }),
})

const existing_attachments = computed({
  get: () => store.state.submission.form.existing_attachments || [],
  set: value => store.commit('submission/SET_FORM', { key: 'existing_attachments', value }),
})

const removeExistingAttachment = index => {
  const next = [...existing_attachments.value]

  next.splice(index, 1)
  existing_attachments.value = next
}

const document_source = computed({
  get: () => store.state.submission.form.document_source || 'TEMPLATE',
  set: value => store.commit('submission/SET_FORM', { key: 'document_source', value }),
})

const editor_content = computed({
  get: () => store.state.submission.form.editor_content || '',
  set: value => store.commit('submission/SET_FORM', { key: 'editor_content', value }),
})

const template_values = computed({
  get: () => {
    const val = store.state.submission.form.template_values
    
    return val && typeof val === 'object' && !Array.isArray(val) ? val : {}
  },
  set: value => store.commit('submission/SET_FORM', { key: 'template_values', value }),
})

const filepath = computed({
  get: () => store.state.submission.form.filepath || '',
  set: value => store.commit('submission/SET_FORM', { key: 'filepath', value }),
})

const groups = computed({
  get: () => store.state.submission.form.groups,
  set: value => store.commit('submission/SET_FORM', { key: 'groups', value }),
})

const units = computed({
  get: () => store.state.submission.form.units,
  set: value => store.commit('submission/SET_FORM', { key: 'units', value }),
})

const users = computed({
  get: () => store.state.submission.form.users,
  set: value => store.commit('submission/SET_FORM', { key: 'users', value }),
})

// --- Master Template Logic ---
const templates = ref([])
const templateLoading = ref(false)
const selectedTemplateId = ref(null)
const rawTemplateHtml = ref('')
const lastSyncedTemplateHtml = ref('')

const selectedTemplate = computed(() =>
  (templates.value || []).find(t => t.id === selectedTemplateId.value) || null,
)

const activeTemplateFields = computed(() =>
  normalizeSchemaFields(selectedTemplate.value?.schema_fields),
)

const getTableListRows = key => {
  const arr = template_values.value?.[key]
  
  return Array.isArray(arr) && arr.length > 0 ? arr : ['']
}

const syncTemplateEditorIfPristine = nextValues => {
  if (!rawTemplateHtml.value) return
  if (!editor_content.value || editor_content.value === lastSyncedTemplateHtml.value) {
    const rendered = applyTemplateValuesToHtml(
      rawTemplateHtml.value,
      activeTemplateFields.value,
      nextValues,
    )

    editor_content.value = rendered
    lastSyncedTemplateHtml.value = rendered
  }
}

const updateTemplateField = (key, value) => {
  const next = { ...template_values.value, [key]: value }

  template_values.value = next
  syncTemplateEditorIfPristine(next)
}

const addTableListRow = key => {
  const current = [...getTableListRows(key), '']

  updateTemplateField(key, current)
}

const updateTableListRow = (key, index, value) => {
  const current = [...getTableListRows(key)]

  current[index] = value
  updateTemplateField(key, current)
}

const removeTableListRow = (key, index) => {
  const current = [...getTableListRows(key)]

  current.splice(index, 1)
  updateTemplateField(key, current.length > 0 ? current : [''])
}

const applyTemplateVariablesToEditor = () => {
  const sourceHtml = rawTemplateHtml.value || editor_content.value
  if (!sourceHtml) {
    toast.info('Pilih atau muat template terlebih dahulu sebelum menerapkan variabel.')
    
    return
  }

  const rendered = applyTemplateValuesToHtml(
    sourceHtml,
    activeTemplateFields.value,
    template_values.value,
  )

  editor_content.value = rendered
  lastSyncedTemplateHtml.value = rendered
  toast.success('Isian variabel template berhasil diterapkan ke naskah Word.')
}

const templateOptions = computed(() => {
  return (templates.value || [])
    .filter(t => t.is_active !== false)
    .map(t => ({
      title: `${t.title} (${t.code})`,
      value: t.id,
    }))
})

const loadTemplatesList = async () => {
  templateLoading.value = true
  try {
    const list = await store.dispatch('submission/FetchTemplates')

    templates.value = list || []
  } catch (e) {
    console.error(e)
  } finally {
    templateLoading.value = false
  }
}

const onSelectTemplate = async val => {
  const id = typeof val === 'object' && val !== null ? val.value || val.id : val

  selectedTemplateId.value = id
  store.commit('submission/SET_FORM', { key: 'template_id', value: id || null })

  if (id) {
    document_source.value = 'TEMPLATE'

    const t = (templates.value || []).find(x => x.id === id)
    if (t) {
      if (!type.value) type.value = t.type
      if (!title.value) title.value = t.title
      template_values.value = initTemplateValues(t.schema_fields, template_values.value)
    }
    await loadTemplateContent(id)
  } else {
    rawTemplateHtml.value = ''
    lastSyncedTemplateHtml.value = ''
  }
}

const loadTemplateContent = async id => {
  if (!id) return
  loadingContent.value = true
  try {
    const data = await store.dispatch('submission/LoadTemplateContent', {
      id,
      title: title.value,
      pickup_plan: pickup_plan.value,
    })

    if (data) {
      const baseHtml = data.html || ''

      rawTemplateHtml.value = baseHtml
      if (baseHtml) {
        const rendered = applyTemplateValuesToHtml(
          baseHtml,
          activeTemplateFields.value,
          template_values.value,
        )

        editor_content.value = rendered
        lastSyncedTemplateHtml.value = rendered
      }
      if (data.filepath) filepath.value = data.filepath
      toast.success('Format naskah template berhasil dimuat ke editor')
    }
  } catch (e) {
    console.error('Failed to load template content:', e)
  } finally {
    loadingContent.value = false
  }
}

const reloadCurrentTemplate = () => {
  if (selectedTemplateId.value) {
    loadTemplateContent(selectedTemplateId.value)
  }
}

// --- Upload Docx File Logic ---
const handleUploadDocxFile = async fileList => {
  const file = Array.isArray(fileList) ? fileList[0] : fileList
  if (!file) return

  uploadingDocx.value = true
  try {
    const res = await store.dispatch('submission/UploadDraftDocx', file)
    if (res) {
      editor_content.value = res.html || ''
      filepath.value = res.filepath || ''
      document_source.value = 'UPLOAD'
      selectedTemplateId.value = null
      store.commit('submission/SET_FORM', { key: 'template_id', value: null })
    }
  } catch (err) {
    console.error(err)
  } finally {
    uploadingDocx.value = false
  }
}

const resetToDefaultBlank = () => {
  document_source.value = 'BLANK'
  selectedTemplateId.value = null
  store.commit('submission/SET_FORM', { key: 'template_id', value: null })
  filepath.value = ''
  editor_content.value = `
    <p style="text-align: center"><strong>KEPUTUSAN DIREKTUR POLITEKNIK NEGERI BATAM</strong></p>
    <p style="text-align: center"><strong>NOMOR: .../PL29/.../2026</strong></p>
    <p style="text-align: center"><strong>TENTANG</strong></p>
    <p style="text-align: center"><strong>${(title.value || 'JUDUL KEPUTUSAN DIREKTUR').toUpperCase()}</strong></p>
    <p><br></p>
    <p style="text-align: center"><strong>DIREKTUR POLITEKNIK NEGERI BATAM,</strong></p>
    <p><br></p>
    <p><strong>Menimbang:</strong></p>
    <ol>
      <li>bahwa dalam rangka kelancaran pelaksanaan kegiatan...</li>
      <li>bahwa berdasarkan pertimbangan sebagaimana dimaksud...</li>
    </ol>
    <p><strong>Mengingat:</strong></p>
    <ol>
      <li>Undang-Undang Nomor 12 Tahun 2012 tentang Pendidikan Tinggi;</li>
      <li>Peraturan Pemerintah Republik Indonesia Nomor 4 Tahun 2014;</li>
    </ol>
    <p style="text-align: center"><strong>MEMUTUSKAN:</strong></p>
    <p><strong>Menetapkan:</strong></p>
    <p><strong>KESATU:</strong> ...</p>
    <p><strong>KEDUA:</strong> Keputusan ini mulai berlaku pada tanggal ditetapkan.</p>
  `
}

const onChangeDocumentSource = newSource => {
  document_source.value = newSource
  if (newSource === 'BLANK' && (!editor_content.value || editor_content.value === '<p></p>')) {
    resetToDefaultBlank()
  }
}

const handleDownloadDocx = () => {
  if (filepath.value) {
    openRepositoryFile(filepath.value)
  } else {
    toast.info('Dokumen akan otomatis di-generate saat disimpan sebagai draf atau diajukan')
  }
}

const validateSubmissionRequirements = () => {
  // Check users, groups, or units
  const hasTarget = (users.value?.length || 0) > 0 || (groups.value?.length || 0) > 0 || (units.value?.length || 0) > 0
  if (!hasTarget) {
    toast.error('Pilih minimal satu Pegawai, Unit Kerja, atau Kelompok penerima SK di bagian bawah.')
    
    return false
  }

  // Check editor content
  const cleanContent = (editor_content.value || '').replace(/<[^>]*>/g, '').trim()
  if (!cleanContent && !filepath.value) {
    toast.error('Naskah dokumen surat wajib diisi pada editor Word sebelum diajukan.')
    
    return false
  }

  return true
}

const onPosted = async () => {
  const { valid } = await ref_form.value.validate()
  if (!valid) {
    toast.error('Mohon lengkapi seluruh field bertanda bintang (*)')
    
    return
  }

  if (!validateSubmissionRequirements()) return

  store.commit('submission/SET_FORM', {
    key: 'status',
    value: 'POSTED',
  })

  await executeSubmit()
}

const handleSubmit = async () => {
  const { valid } = await ref_form.value.validate()
  if (!valid) {
    toast.error('Mohon lengkapi seluruh field bertanda bintang (*)')
    
    return
  }

  if (!validateSubmissionRequirements()) return

  // In draft mode, keep status DRAFT
  if (!submission_id.value || status.value !== 'POSTED') {
    store.commit('submission/SET_FORM', {
      key: 'status',
      value: 'DRAFT',
    })
  }

  await executeSubmit()
}

const executeSubmit = async () => {
  try {
    if (submission_id.value) {
      const res = await store.dispatch('submission/Update', submission_id.value)
      if (res) handleClose()
    } else {
      const res = await store.dispatch('submission/Create')
      if (res) handleClose()
    }
  } catch (e) {
    console.error('Submit error:', e)
  }
}

onMounted(async () => {
  await Promise.all([
    store.dispatch('documentType/FetchActiveDocumentTypes'),
    loadTemplatesList(),
  ])

  if (submission_id.value) {
    const data = await store.dispatch('submission/SetFormUpdate', submission_id.value)
    if (data) {
      if (data.document_source) {
        documentSourceTab.value = data.document_source
      }
      if (data.template_id) {
        selectedTemplateId.value = data.template_id

        const matchedTpl = (templates.value || []).find(t => t.id === data.template_id)
        if (matchedTpl) {
          template_values.value = initTemplateValues(
            matchedTpl.schema_fields,
            data.template_values || template_values.value,
          )
        }
      }
    }
  } else {
    store.commit('submission/RESET_FORM')
    store.commit('submission/SET_IS_UPDATE', '')

    // New submission default
    documentSourceTab.value = 'TEMPLATE'

    // Default blank template if user chooses to start typing immediately
    if (!editor_content.value) {
      resetToDefaultBlank()
    }
  }
})
</script>

<style lang="scss" scoped>
.sticky-header {
  position: sticky;
  z-index: 20;
  inset-block-start: 64px;
  transition: all 0.25s ease-in-out;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.04);
}
</style>
