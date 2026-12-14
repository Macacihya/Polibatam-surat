<template>
  <VForm
    ref="ref_form"
    validate-on="submit lazy"
    @submit.prevent="handleSubmit"
  >
    <VCard
      :loading="loading"
      class="overflow-visible"
    >
      <div class="sticky-header bg-background border-b">
        <VCardText class="d-flex justify-space-between align-center flex-wrap gap-3">
          <div>
            <VCardTitle>
              Form Penerbitan Dokumen SK
            </VCardTitle>
            <VCardSubtitle>
              Penerbitan nomor dan pengesahan Surat Keputusan Politeknik Negeri Batam
            </VCardSubtitle>
          </div>
          <div class="d-flex flex-row-reverse gap-3 align-center">
            <VBtn
              type="submit"
              color="primary"
              :loading="loading"
            >
              <VIcon
                icon="tabler-check"
                start
              />
              Terbitkan SK
            </VBtn>
            <VBtn
              variant="tonal"
              @click="handleClose"
            >
              Batal
            </VBtn>
          </div>
        </VCardText>
      </div>

      <VCardText class="pt-6">
        <VAlert
          variant="tonal"
          color="info"
          icon="tabler-file-type-pdf"
          class="mb-6"
        >
          Saat Anda klik <strong>Terbitkan SK</strong>, sistem akan menyematkan nomor surat, info penandatangan, link TTE, dan QR/barcode validasi lalu mengonversi naskah Word menjadi <strong>PDF Resmi</strong> secara otomatis (kecuali Anda mengunggah berkas PDF manual di bawah).
        </VAlert>

        <VRow>
          <VCol cols="12">
            <div
              v-if="existingFilepath"
              class="d-flex align-center justify-space-between pa-3 mb-2 bg-grey-50 rounded border flex-wrap gap-2"
            >
              <div class="d-flex align-center gap-2">
                <VIcon
                  icon="tabler-file-text"
                  color="success"
                  size="20"
                />
                <span class="text-subtitle-2 font-weight-medium">
                  Dokumen Draf Word Terlampir dari Pengajuan
                </span>
              </div>
              <VBtn
                size="small"
                variant="tonal"
                color="primary"
                :href="resolveRepositoryUrl(existingFilepath)"
                target="_blank"
                prepend-icon="tabler-download"
              >
                Unduh Draf Dokumen
              </VBtn>
            </div>

            <VFileInput
              v-model="localFile"
              show-size
              chips
              label="Unggah Berkas Dokumen SK Manual (Opsional jika sudah ada draf Word)"
              prepend-icon="tabler-file-upload"
              accept=".pdf,.docx,.doc"
              :placeholder="existingFilepath ? 'Biarkan kosong agar sistem mengonversi draf Word menjadi PDF resmi secara otomatis' : 'Pilih berkas dokumen SK'"
              :messages="existingFilepath ? 'Kosongkan untuk generate PDF resmi otomatis dari draf Word + QR/TTE, atau unggah PDF bertandatangan manual.' : 'Unggah berkas atau gunakan konten editor pengajuan'"
              :rules="(existingFilepath || hasEditorContent) ? [] : [requiredValidator]"
            />
          </VCol>

          <VCol
            cols="12"
            md="6"
          >
            <AppDateTimePicker
              v-model="localDate"
              label="Tanggal Surat Terbit*"
              :rules="[requiredValidator]"
            />
          </VCol>

          <VCol
            cols="12"
            md="6"
          >
            <AppTextField
              v-model="localCode"
              label="Nomor Surat Resmi*"
              placeholder="Contoh: 001/PL29/SK/XII/2026"
              :loading="previewLoading"
              :rules="[requiredValidator]"
              :hint="numberingHint"
              persistent-hint
            >
              <template #append-inner>
                <IconBtn
                  size="x-small"
                  color="primary"
                  :disabled="previewLoading"
                  aria-label="Muat ulang saran nomor"
                  @click="loadSuggestedNumber(true)"
                >
                  <VIcon
                    icon="tabler-refresh"
                    size="16"
                  />
                  <VTooltip
                    activator="parent"
                    location="top"
                  >
                    Muat Ulang Saran Nomor Otomatis
                  </VTooltip>
                </IconBtn>
              </template>
            </AppTextField>
          </VCol>
            
          <VCol
            cols="12"
          >
            <AppTextField
              v-model="localTitle"
              label="Nama / Judul Surat*"
              placeholder="Judul lengkap naskah dinas..."
              :rules="[requiredValidator]"
            />
          </VCol>
        </VRow>

        <!-- PRATINJAU PENANDATANGAN, LINK TTE & QR BARCODE (FR-25, FR-27, FR-28) -->
        <VCard
          variant="outlined"
          class="mt-6"
        >
          <VCardItem>
            <template #prepend>
              <VAvatar
                color="primary"
                variant="tonal"
                rounded
              >
                <VIcon icon="tabler-qrcode" />
              </VAvatar>
            </template>
            <VCardTitle>Pratinjau Penandatangan, TTE &amp; QR Barcode Resmi</VCardTitle>
            <VCardSubtitle>Data ini akan disematkan otomatis ke dalam dokumen PDF resmi saat diterbitkan</VCardSubtitle>
          </VCardItem>

          <VDivider />

          <VCardText>
            <VRow align="center">
              <VCol
                cols="12"
                md="8"
              >
                <div class="d-flex flex-column gap-3 text-body-2">
                  <div class="d-flex justify-space-between gap-2 flex-wrap">
                    <span class="text-medium-emphasis">Penandatangan</span>
                    <span class="font-weight-semibold">{{ signerFullName || '-' }}</span>
                  </div>
                  <div class="d-flex justify-space-between gap-2 flex-wrap">
                    <span class="text-medium-emphasis">NIK / NIP</span>
                    <span class="font-weight-medium">{{ signerInfo?.nip || '-' }}</span>
                  </div>
                  <div class="d-flex justify-space-between gap-2 flex-wrap">
                    <span class="text-medium-emphasis">Jabatan / Peran</span>
                    <span class="font-weight-medium">{{ signerInfo?.staff || getRoleMeta(signerInfo).label }}</span>
                  </div>
                  <div class="d-flex justify-space-between gap-2 flex-wrap">
                    <span class="text-medium-emphasis">Judul Dokumen</span>
                    <span class="font-weight-medium text-end">{{ localTitle || '-' }}</span>
                  </div>
                  <div class="d-flex justify-space-between gap-2 flex-wrap align-center">
                    <span class="text-medium-emphasis">Status &amp; Link TTE Profil</span>
                    <div
                      v-if="signerInfo?.tte_link"
                      class="d-flex align-center gap-2 flex-wrap justify-end"
                    >
                      <VChip
                        color="success"
                        size="x-small"
                        variant="tonal"
                      >
                        TTE Tersedia
                      </VChip>
                      <a
                        :href="resolvedSignerTteUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-primary text-caption text-decoration-underline"
                      >
                        {{ signerInfo.tte_link }}
                      </a>
                    </div>
                    <div
                      v-else
                      class="d-flex align-center gap-2 flex-wrap"
                    >
                      <VChip
                        color="warning"
                        size="x-small"
                        variant="tonal"
                      >
                        Link TTE Belum Diatur
                      </VChip>
                      <VBtn
                        v-if="isSignerCurrentUser"
                        to="/profile"
                        size="x-small"
                        variant="tonal"
                        color="primary"
                      >
                        Atur di Profil
                      </VBtn>
                    </div>
                  </div>
                </div>
              </VCol>

              <VCol
                cols="12"
                md="4"
                class="text-center"
              >
                <div class="border rounded pa-3 d-inline-block bg-surface">
                  <img
                    v-if="qrPreviewUrl"
                    :src="qrPreviewUrl"
                    alt="Pratinjau QR Barcode Dokumen"
                    style="width: 150px; height: 150px; display: block;"
                  >
                  <div
                    v-else
                    class="py-8 px-4 text-caption text-disabled"
                  >
                    Memuat QR...
                  </div>
                  <div class="text-caption text-medium-emphasis mt-2">
                    Pratinjau QR/Barcode PDF
                  </div>
                </div>
              </VCol>
            </VRow>
          </VCardText>
        </VCard>
      </VCardText>

      <VCardText>
        <VExpansionPanels
          v-model="panel"
          multiple
        >
          <AppExpansionPanel
            :title="`Penerima Pegawai (${localUsers?.length || 0})`"
            class="px-0"
          >
            <TableSelectUser v-model="localUsers" />
          </AppExpansionPanel>
          
          <AppExpansionPanel
            :title="`Penerima Unit Kerja (${localUnits?.length || 0})`"
            class="px-0"
          >
            <TableSelectUnit v-model="localUnits" />
          </AppExpansionPanel> 
         
          <AppExpansionPanel
            :title="`Penerima Kelompok / Group (${localGroups?.length || 0})`"
            class="px-0"
          >
            <TableSelectGroup v-model="localGroups" />
          </AppExpansionPanel>
        </VExpansionPanels>
      </VCardText>
    </VCard>
  </VForm>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useVuex } from '@/utils/vuex'
import { getCurrentUser, getRoleMeta, hasRole, resolveRepositoryUrl } from '@/utils/utils'
import { toast } from 'vue-sonner'
import moment from 'moment'
import QRCode from 'qrcode'

const store = useVuex()
const router = useRouter()
const route = useRoute()
const ref_form = ref()
const panel = ref([0])
const submission_id = ref(route.query.submission_id)

const submissionData = ref(null)
const numberingPreview = ref(null)
const qrPreviewUrl = ref('')

const localFile = ref(null)
const existingFilepath = ref('')
const localTitle = ref('')
const localCode = ref('')
const localDate = ref(moment().format('YYYY-MM-DD'))
const localUsers = ref([])
const localUnits = ref([])
const localGroups = ref([])

const handleClose = () => router.push('/submission')

const loading = computed(() => store.state.submission.loading.form)
const previewLoading = computed(() => store.state.numbering?.loading?.preview || false)

const hasEditorContent = computed(() => {
  const html = submissionData.value?.editor_content || ''

  return html.replace(/<[^>]*>/g, '').trim().length > 0
})

const numberingHint = computed(() => {
  if (!numberingPreview.value) {
    return 'Nomor surat dapat diedit manual sebelum diterbitkan'
  }

  return `Pola aktif: ${numberingPreview.value.pattern} (Urutan #${numberingPreview.value.next_number}) — dapat disesuaikan manual`
})

const signerInfo = computed(() => {
  const data = submissionData.value
  const verifications = Array.isArray(data?.verifications) ? [...data.verifications] : []
  verifications.sort((a, b) => Number(b.stage || 0) - Number(a.stage || 0))
  const approvedVerifier = verifications.find(v => v.status === 'APPROVED' && v.verifier)?.verifier

  return approvedVerifier || data?.creator || getCurrentUser()
})

const signerFullName = computed(() => {
  const s = signerInfo.value
  if (!s) return ''

  return [s.gelar_dpn, s.nama, s.gelar_blk].filter(Boolean).join(' ')
})

const isSignerCurrentUser = computed(() => {
  const me = getCurrentUser()
  if (!me || !signerInfo.value) return false

  return me.id === signerInfo.value.id || me.nip === signerInfo.value.nip
})

const resolvedSignerTteUrl = computed(() => resolveRepositoryUrl(signerInfo.value?.tte_link || ''))

const buildQrPreview = async () => {
  const signer = signerInfo.value
  if (!signer) {
    qrPreviewUrl.value = ''

    return
  }

  const dateText = localDate.value
    ? new Date(localDate.value).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      })
    : '-'

  const tteLink = signer.tte_link || null
  const qrContent = tteLink
    ? `${tteLink}\n---\nNama: ${signer.nama || '-'}\nNIK: ${signer.nip || '-'}\nJudul: ${localTitle.value || '-'}\nNo: ${localCode.value || '-'}`
    : JSON.stringify({
        nama: signer.nama || '-',
        nik: signer.nip || '-',
        judul_dokumen: localTitle.value || '-',
        nomor_surat: localCode.value || '-',
        tanggal_terbit: dateText,
        document_id: submission_id.value,
      })

  try {
    qrPreviewUrl.value = await QRCode.toDataURL(qrContent, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
  } catch (err) {
    console.warn('QR preview error:', err)
  }
}

watch([localTitle, localCode, localDate, signerInfo], () => {
  buildQrPreview()
})

const loadSuggestedNumber = async (forceReplace = false) => {
  const docType = submissionData.value?.type || store.state.submission.form.type || 'SURAT_KEPUTUSAN'
  const firstUnit = submissionData.value?.units?.[0]?.unit_name || localUnits.value?.[0]
  const preview = await store.dispatch('numbering/PreviewNumber', {
    type: docType,
    unit: firstUnit,
  })
  if (preview) {
    numberingPreview.value = preview
    if (preview.suggested_code && (forceReplace || !localCode.value)) {
      localCode.value = preview.suggested_code
    }
  }
}

const handleSubmit = async () => {
  const { valid } = await ref_form.value.validate()
  if (!valid) {
    toast.error('Mohon lengkapi seluruh field bertanda bintang (*)')
    return
  }

  if (!submission_id.value) {
    toast.error('ID pengajuan tidak ditemukan')
    return
  }

  // Determine final filepath (uploaded file or existing filepath string)
  const hasPickedFile = Array.isArray(localFile.value)
    ? localFile.value.length > 0
    : Boolean(localFile.value)

  let finalFile = existingFilepath.value
  if (hasPickedFile) {
    finalFile = Array.isArray(localFile.value) ? localFile.value[0] : localFile.value
  }

  if (!finalFile && !hasEditorContent.value) {
    toast.error('Berkas dokumen SK wajib dilampirkan')
    return
  }

  const isAutoNumber = Boolean(
    numberingPreview.value?.suggested_code &&
    localCode.value === numberingPreview.value.suggested_code,
  )

  // Commit synchronized state to store form once
  store.commit('submission/SET_FORM', { key: 'title', value: localTitle.value })
  store.commit('submission/SET_FORM', { key: 'code', value: localCode.value })
  store.commit('submission/SET_FORM', { key: 'auto_number', value: isAutoNumber })
  store.commit('submission/SET_FORM', { key: 'date', value: localDate.value })
  store.commit('submission/SET_FORM', { key: 'filepath', value: finalFile || '' })
  store.commit('submission/SET_FORM', { key: 'users', value: localUsers.value })
  store.commit('submission/SET_FORM', { key: 'units', value: localUnits.value })
  store.commit('submission/SET_FORM', { key: 'groups', value: localGroups.value })

  try {
    const res = await store.dispatch('submission/Publish', submission_id.value)
    if (res) {
      handleClose()
    }
  } catch (err) {
    console.error('Publish error:', err)
  }
}

onMounted(async () => {
  if (!hasRole('ADMIN', 'STAFF_TU')) {
    return router.replace('/403')
  }

  if (submission_id.value) {
    try {
      const data = await store.dispatch('submission/SetFormUpdate', submission_id.value)
      if (data) {
        submissionData.value = data
        localTitle.value = data.title || ''
        localDate.value = store.state.submission.form.date || moment().format('YYYY-MM-DD')
        existingFilepath.value = data.filepath || ''
        localUsers.value = data.users?.map(u => u.user_id) || []
        localUnits.value = data.units?.map(u => u.unit_name) || []
        localGroups.value = data.groups?.map(g => g.group_id) || []

        await loadSuggestedNumber(true)
        await buildQrPreview()
      }
    } catch (e) {
      console.error('Error loading form update:', e)
    }
  } else {
    router.replace('/404')
  }
})
</script>

<style lang="scss" scoped>
.sticky-header {
  position: sticky;
  z-index: 9;
  inset-block-start: 64px;
  transition: all 0.3s ease-in-out;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
}
</style>
