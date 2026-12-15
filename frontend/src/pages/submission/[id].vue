<template>
  <div>
    <!-- BANNER CATATAN REVISI / PENOLAKAN -->
    <div
      v-if="submission?.status === 'REVISION'"
      class="mb-5"
    >
      <VAlert
        type="warning"
        variant="tonal"
        prominent
      >
        <div class="d-flex align-center justify-space-between flex-wrap gap-3">
          <div>
            <div class="font-weight-bold text-subtitle-1">
              Pengajuan Perlu Revisi dari Verifikator
            </div>
            <div
              v-if="revisionRemarks"
              class="text-body-2 mt-1"
            >
              <strong>Catatan Revisi:</strong> {{ revisionRemarks }}
            </div>
          </div>
          <VBtn
            v-if="canEditSubmission"
            color="warning"
            variant="flat"
            size="small"
            prepend-icon="tabler-edit"
            :to="`/submission/form?submission_id=${submission.id}`"
          >
            Perbaiki &amp; Ajukan Ulang
          </VBtn>
        </div>
      </VAlert>
    </div>

    <div
      v-else-if="submission?.status === 'REJECTED'"
      class="mb-5"
    >
      <VAlert
        type="error"
        variant="tonal"
        prominent
      >
        <template #title>
          <span class="font-weight-bold">Pengajuan Ditolak Permanen oleh Verifikator</span>
        </template>
        <div
          v-if="rejectRemarks || submission?.logs?.[0]?.reject_remarks"
          class="text-body-2 mt-1"
        >
          <strong>Alasan Penolakan:</strong> {{ rejectRemarks || submission?.logs?.[0]?.reject_remarks }}
        </div>
      </VAlert>
    </div>
      
    <VRow>
      <!-- PROGRES VERIFIKASI 3 TAHAP (STEPPER) -->
      <VCol
        v-if="submission?.status !== 'DRAFT' && tracking?.steps?.length"
        cols="12"
      >
        <VCard
          :loading="tracking_loading"
          title="Progres Alur Verifikasi Berantai"
          :subtitle="trackingSubtitle"
        >
          <template
            v-if="canAdminManageVerifiers"
            #append
          >
            <VBtn
              size="small"
              :color="anyNeedsReplacement ? 'warning' : 'primary'"
              :variant="anyNeedsReplacement ? 'flat' : 'tonal'"
              prepend-icon="tabler-user-edit"
              @click="openReplaceDialog()"
            >
              {{ anyNeedsReplacement ? 'Tunjuk Verifikator Pengganti' : 'Ganti Verifikator' }}
            </VBtn>
          </template>

          <VCardText>
            <VAlert
              v-if="needsReplacementCurrentStage"
              type="warning"
              variant="tonal"
              icon="tabler-user-exclamation"
              class="mb-4"
            >
              <div class="d-flex align-center justify-space-between flex-wrap gap-3">
                <div>
                  <div class="font-weight-bold">
                    Tahap {{ submission?.current_stage }} Terkunci — Menunggu Penunjukan Verifikator Pengganti
                  </div>
                  <div class="text-body-2 mt-1">
                    Pengusul terdaftar sebagai verifikator pada tahap ini sehingga tidak dapat memverifikasi pengajuannya sendiri. {{ isAdmin() ? 'Admin wajib menunjuk verifikator pengganti terlebih dahulu sebelum tahap dapat diproses.' : 'Menunggu Admin menunjuk verifikator pengganti.' }}
                  </div>
                </div>
                <VBtn
                  v-if="isAdmin()"
                  size="small"
                  color="warning"
                  variant="flat"
                  prepend-icon="tabler-user-plus"
                  @click="openReplaceDialog(submission?.current_stage)"
                >
                  Tunjuk Pengganti Sekarang
                </VBtn>
              </div>
            </VAlert>

            <VerificationStepper :steps="tracking.steps" />
          </VCardText>
        </VCard>
      </VCol>

      <!-- KONTEN UTAMA: PRATINJAU NASKAH WORD & DETAIL SURAT -->
      <VCol
        cols="12"
        md="8"
      >
        <VCard
          :loading="loading"
          class="overflow-visible"
        >
          <!-- STICKY HEADER DENGAN STATUS & TOMBOL VERIFIKATOR -->
          <div class="sticky-header bg-background border-b">
            <VCardText class="d-flex justify-space-between align-center flex-wrap gap-3">
              <div>
                <VCardTitle class="d-flex align-center gap-2 flex-wrap">
                  <VChip
                    size="small"
                    :color="getStatus(submission?.status)?.color || 'secondary'"
                    variant="tonal"
                  >
                    {{ getStatus(submission?.status)?.display || submission?.status || '-' }}
                  </VChip>
                  <VChip
                    v-if="submission?.is_tagged"
                    size="small"
                    color="info"
                    variant="outlined"
                  >
                    <VIcon
                      icon="tabler-tag"
                      size="14"
                      start
                    />
                    Ditandai ke Anda
                  </VChip>
                  <span class="text-truncate" style="max-width: 480px;">
                    {{ submission?.title || 'Detail Pengajuan SK' }}
                  </span>
                </VCardTitle>
                <VCardSubtitle>
                  {{ submission?.type || 'Surat Keputusan' }} • Dibuat {{ formatCalendar(submission?.created_at) }}
                </VCardSubtitle>
              </div>

              <!-- ACTION BUTTONS: KEMBALI, EDIT (DRAFT/REVISION), & (SETUJUI / MINTA REVISI / TOLAK UNTUK VERIFIKATOR AKTIF) -->
              <div class="d-flex align-center gap-2 flex-wrap">
                <VBtn
                  v-if="canEditSubmission"
                  color="warning"
                  variant="tonal"
                  size="small"
                  prepend-icon="tabler-pencil"
                  :to="`/submission/form?submission_id=${submission.id}`"
                >
                  Edit
                </VBtn>

                <template v-if="canVerify">
                  <VBtn
                    color="error"
                    variant="tonal"
                    size="small"
                    @click="openDecision('reject')"
                  >
                    <VIcon
                      icon="tabler-x"
                      start
                      size="18"
                    />
                    Tolak
                  </VBtn>

                  <VBtn
                    color="warning"
                    variant="tonal"
                    size="small"
                    @click="openDecision('revision')"
                  >
                    <VIcon
                      icon="tabler-edit"
                      start
                      size="18"
                    />
                    Minta Revisi
                  </VBtn>

                  <VBtn
                    color="success"
                    variant="flat"
                    size="small"
                    @click="openDecision('approve')"
                  >
                    <VIcon
                      icon="tabler-check"
                      start
                      size="18"
                    />
                    Setujui
                  </VBtn>
                </template>

                <VChip
                  v-else-if="needsReplacementCurrentStage"
                  color="warning"
                  size="small"
                  variant="tonal"
                >
                  Menunggu Penunjukan Pengganti
                </VChip>

                <VChip
                  v-else-if="submission?.status === 'POSTED' && isSelfSubmission"
                  color="info"
                  size="small"
                  variant="tonal"
                >
                  Pengajuan Anda (Verifikasi dialihkan)
                </VChip>

                <VBtn
                  variant="tonal"
                  size="small"
                  @click="handleBack"
                >
                  <VIcon
                    icon="tabler-arrow-left"
                    start
                    size="18"
                  />
                  Kembali
                </VBtn>
              </div>
            </VCardText>
          </div>

          <VCardText class="pt-5">
            <!-- INFO RINGKAS & WAKTU TERPISAH (FR-15) -->
            <VRow class="mb-4">
              <VCol
                cols="12"
                sm="6"
                md="4"
              >
                <p class="text-caption text-medium-emphasis mb-1">Jenis Surat</p>
                <p class="text-body-1 font-weight-medium">{{ submission?.type || '-' }}</p>
              </VCol>
              <VCol
                cols="12"
                sm="6"
                md="4"
              >
                <p class="text-caption text-medium-emphasis mb-1">Rencana Pengambilan / Terbit</p>
                <p class="text-body-1 font-weight-medium">{{ formatTanggal(submission?.pickup_plan) }}</p>
              </VCol>
              <VCol
                cols="12"
                sm="6"
                md="4"
              >
                <p class="text-caption text-medium-emphasis mb-1">Terakhir Diperbarui</p>
                <p class="text-body-1 font-weight-medium">{{ formatCalendar(submission?.updated_at) }}</p>
              </VCol>
              <VCol
                cols="12"
                sm="6"
                md="4"
              >
                <p class="text-caption text-medium-emphasis mb-1">Waktu Draft Dibuat</p>
                <p class="text-body-1 font-weight-medium">{{ submission?.drafted_at ? formatCalendar(submission.drafted_at) : '-' }}</p>
              </VCol>
              <VCol
                cols="12"
                sm="6"
                md="4"
              >
                <p class="text-caption text-medium-emphasis mb-1">Waktu Diajukan</p>
                <p class="text-body-1 font-weight-medium">{{ submission?.submitted_at ? formatCalendar(submission.submitted_at) : '-' }}</p>
              </VCol>
              <VCol
                cols="12"
                sm="6"
                md="4"
              >
                <p class="text-caption text-medium-emphasis mb-1">Waktu Diterbitkan</p>
                <p class="text-body-1 font-weight-medium">{{ submission?.published_at ? formatCalendar(submission.published_at) : '-' }}</p>
              </VCol>
            </VRow>

            <!-- DAFTAR BERKAS LAMPIRAN (FR-12) -->
            <VCard
              v-if="submissionAttachments.length > 0"
              variant="outlined"
              class="mb-6 pa-4"
            >
              <div class="d-flex align-center gap-2 mb-3">
                <VIcon
                  icon="tabler-paperclip"
                  color="primary"
                />
                <span class="text-subtitle-1 font-weight-bold">
                  Lampiran Pendukung ({{ submissionAttachments.length }} berkas)
                </span>
              </div>

              <div class="d-flex flex-column gap-2">
                <div
                  v-for="(att, idx) in submissionAttachments"
                  :key="att.id || `${att.filepath}-${idx}`"
                  class="d-flex align-center justify-space-between gap-3 pa-2 rounded border bg-var-theme-background flex-wrap"
                >
                  <div class="d-flex align-center gap-2 text-body-2">
                    <VIcon
                      icon="tabler-file"
                      size="18"
                      color="primary"
                    />
                    <span class="font-weight-medium">{{ att.filename || att.filepath }}</span>
                  </div>
                  <VBtn
                    size="small"
                    variant="tonal"
                    color="primary"
                    :href="resolveRepositoryUrl(att.filepath)"
                    target="_blank"
                    rel="noopener noreferrer"
                    prepend-icon="tabler-download"
                  >
                    Unduh
                  </VBtn>
                </div>
              </div>
            </VCard>

            <!-- PRATINJAU NASKAH DOKUMEN WORD (READONLY WORD WORKSPACE) -->
            <div class="mb-6">
              <div class="d-flex align-center justify-space-between mb-3 flex-wrap gap-2">
                <div class="d-flex align-center gap-2">
                  <VIcon
                    icon="tabler-file-word"
                    color="primary"
                    size="22"
                  />
                  <span class="text-h6 font-weight-bold">Pratinjau Naskah Dokumen Surat (Word)</span>
                </div>
                <div class="d-flex align-center gap-2 flex-wrap">
                  <VChip
                    v-if="submission?.template?.title"
                    size="small"
                    color="primary"
                    variant="outlined"
                  >
                    Format Template: {{ submission.template.title }}
                  </VChip>
                  <VBtn
                    v-if="officialPdfPath"
                    size="small"
                    color="success"
                    variant="flat"
                    :href="resolveRepositoryUrl(officialPdfPath)"
                    target="_blank"
                    rel="noopener noreferrer"
                    prepend-icon="tabler-file-type-pdf"
                  >
                    Unduh PDF Resmi
                  </VBtn>
                </div>
              </div>

              <!-- Komponen WordDocumentEditor Readonly -->
              <WordDocumentEditor
                :model-value="docHtml"
                :readonly="true"
                :filepath="activeDocumentFilepath"
                :signature-info="signatureInfo"
              />
            </div>

            <!-- DISTRIBUSI PENERIMA SK (PEGAWAI, UNIT, GROUP) -->
            <VCard
              variant="outlined"
              class="pa-4 mb-4"
            >
              <div class="text-subtitle-1 font-weight-bold mb-3 d-flex align-center gap-2">
                <VIcon icon="tabler-users" />
                <span>Penerima Distribusi Surat Keputusan</span>
              </div>

              <VTabs v-model="currentTab" density="compact" class="mb-4">
                <VTab value="users">Pegawai ({{ submission?.users?.length || 0 }})</VTab>
                <VTab value="units">Unit Kerja ({{ submission?.units?.length || 0 }})</VTab>
                <VTab value="groups">Kelompok / Grup ({{ submission?.groups?.length || 0 }})</VTab>
              </VTabs>

              <VWindow v-model="currentTab">
                <VWindowItem value="users">
                  <VDataTable
                    :headers="[
                      { title: 'NIP', key: 'user.nip' },
                      { title: 'Nama', key: 'user.nama' },
                      { title: 'Staff', key: 'user.staff' },
                      { title: 'Unit', key: 'user.unit' },
                    ]"
                    :items="submission?.users || []"
                    :items-per-page="5"
                    density="compact"
                    class="text-no-wrap"
                  />
                </VWindowItem>

                <VWindowItem value="units">
                  <VDataTable
                    :headers="[
                      { title: 'Unit Kerja', key: 'unit_name' },
                    ]"
                    :items="submission?.units || []"
                    :items-per-page="5"
                    density="compact"
                    class="text-no-wrap"
                  />
                </VWindowItem>

                <VWindowItem value="groups">
                  <VDataTable
                    :headers="[
                      { title: 'Nama Grup', key: 'group.name' },
                      { title: 'Catatan', key: 'group.note' },
                    ]"
                    :items="submission?.groups || []"
                    :items-per-page="5"
                    density="compact"
                    class="text-no-wrap"
                  />
                </VWindowItem>
              </VWindow>
            </VCard>

            <!-- RIWAYAT VERSI DOKUMEN HASIL REVISI (FR-31) -->
            <VCard
              variant="outlined"
              class="pa-4 mb-4"
              :loading="versionsLoading"
            >
              <div class="d-flex align-center justify-space-between mb-3 flex-wrap gap-2">
                <div class="text-subtitle-1 font-weight-bold d-flex align-center gap-2">
                  <VIcon
                    icon="tabler-history"
                    color="primary"
                  />
                  <span>Riwayat Versi Dokumen ({{ documentVersions.length }})</span>
                </div>
              </div>

              <div
                v-if="!documentVersions.length"
                class="text-body-2 text-medium-emphasis py-3 text-center"
              >
                Belum ada catatan riwayat versi dokumen untuk pengajuan ini.
              </div>

              <VTable
                v-else
                density="compact"
                class="border rounded text-no-wrap"
              >
                <thead>
                  <tr>
                    <th>Versi</th>
                    <th>Status</th>
                    <th>Catatan Perubahan</th>
                    <th>Dibuat Oleh</th>
                    <th>Waktu</th>
                    <th class="text-end">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="ver in documentVersions"
                    :key="ver.id || ver.version_number"
                  >
                    <td>
                      <div class="d-flex align-center gap-2">
                        <VChip
                          size="x-small"
                          color="primary"
                          variant="tonal"
                        >
                          v{{ ver.version_number }}
                        </VChip>
                        <VChip
                          v-if="ver.is_active"
                          size="x-small"
                          color="success"
                          variant="flat"
                        >
                          Versi Aktif/Terbit
                        </VChip>
                      </div>
                    </td>
                    <td>
                      <VChip
                        size="x-small"
                        :color="getStatus(ver.status)?.color || 'secondary'"
                        variant="tonal"
                      >
                        {{ getStatus(ver.status)?.display || ver.status }}
                      </VChip>
                    </td>
                    <td class="text-wrap" style="max-width: 240px;">
                      {{ ver.notes || '-' }}
                    </td>
                    <td>{{ ver.creator?.nama || '-' }}</td>
                    <td>{{ formatCalendar(ver.created_at) }}</td>
                    <td class="text-end">
                      <div class="d-flex justify-end align-center gap-1">
                        <VBtn
                          v-if="ver.editor_content"
                          size="x-small"
                          variant="tonal"
                          color="info"
                          prepend-icon="tabler-eye"
                          @click="openVersionPreview(ver)"
                        >
                          Pratinjau
                        </VBtn>
                        <VBtn
                          v-if="ver.filepath"
                          size="x-small"
                          variant="tonal"
                          color="primary"
                          :href="resolveRepositoryUrl(ver.filepath)"
                          target="_blank"
                          rel="noopener noreferrer"
                          prepend-icon="tabler-download"
                        >
                          Unduh
                        </VBtn>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </VTable>
            </VCard>

            <!-- FOOTER INFO: PENGUSUL & PENGUBAH -->
            <div class="d-flex justify-end gap-8 flex-wrap mt-6 pt-4 border-t">
              <div v-if="submission?.creator">
                <p class="text-caption text-medium-emphasis mb-1">Diajukan Oleh:</p>
                <CardUser :user="submission.creator" />
              </div>
              <div v-if="submission?.modifier">
                <p class="text-caption text-medium-emphasis mb-1">Terakhir Diubah Oleh:</p>
                <CardUser :user="submission.modifier" />
              </div>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <!-- SIDEBAR: LOG AKTIVITAS -->
      <VCol
        cols="12"
        md="4"
      >
        <VCard
          :loading="loading"
          class="sticky-sidebar"
          title="Log Jejak Audit"
          subtitle="Riwayat aktivitas dan verifikasi"
        >
          <VCardText style="max-height: 600px; overflow-y: auto;">
            <VTimeline
              side="end"
              align="start"
              line-inset="8"
              truncate-line="both"
              density="compact"
            >
              <VTimelineItem
                v-for="log in (submission?.logs || [])"
                :key="log.id"
                :dot-color="getStatus(log.status)?.color || 'primary'"
                size="x-small"
              >
                <div class="d-flex justify-space-between align-center gap-2 flex-wrap mb-1">
                  <span class="text-subtitle-2 font-weight-bold">
                    {{ getStatus(log.status)?.display || log.status }}
                  </span>
                  <span class="text-caption text-medium-emphasis">
                    {{ formatCalendar(log.created_at) }}
                  </span>
                </div>

                <div v-if="log.remarks" class="text-body-2 mb-2 text-medium-emphasis">
                  {{ log.remarks }}
                </div>
                <div v-if="log.reject_remarks" class="text-caption text-error mb-2">
                  <strong>Alasan:</strong> {{ log.reject_remarks }}
                </div>

                <CardUser v-if="log.creator" :user="log.creator" />
              </VTimelineItem>
            </VTimeline>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>

    <!-- VERIFICATION DECISION DIALOG (APPROVE / REJECT) -->
    <VerificationDecisionDialog
      v-model:isDialogVisible="isDecisionVisible"
      :mode="decisionMode"
      :submission="submission"
    />

    <!-- REPLACE STAGE VERIFIER DIALOG (ADMIN STRICT MODE) -->
    <ReplaceVerifierDialog
      v-model:isDialogVisible="isReplaceDialogVisible"
      :submission="submission"
      :default-stage="replaceTargetStage"
      @replaced="() => fetchSubmission(submission_id)"
    />

    <!-- DIALOG PRATINJAU VERSI DOKUMEN (FR-31) -->
    <VDialog
      v-model="isVersionPreviewOpen"
      max-width="960"
    >
      <DialogCloseBtn @click="isVersionPreviewOpen = false" />

      <VCard v-if="previewVersion">
        <VCardTitle class="d-flex align-center gap-2 pt-5 px-6 flex-wrap">
          <span>Pratinjau Dokumen Versi v{{ previewVersion.version_number }}</span>
          <VChip
            v-if="previewVersion.is_active"
            size="x-small"
            color="success"
            variant="flat"
          >
            Versi Aktif/Terbit
          </VChip>
        </VCardTitle>
        <VCardSubtitle class="px-6 pb-3">
          {{ previewVersion.notes || '-' }} · {{ formatCalendar(previewVersion.created_at) }}
        </VCardSubtitle>

        <VDivider />

        <VCardText>
          <WordDocumentEditor
            :model-value="previewVersion.editor_content || '<p></p>'"
            :readonly="true"
            :filepath="previewVersion.filepath || ''"
          />
        </VCardText>
      </VCard>
    </VDialog>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useVuex } from '@/utils/vuex'
import { formatCalendar, formatTanggal, getCurrentUser, getRoleMeta, getVerifierStages, isAdmin, resolveRepositoryUrl } from '@/utils/utils'
import WordDocumentEditor from '@/components/organisms/submission/WordDocumentEditor.vue'
import VerificationDecisionDialog from '@/views/verification/verification-decision-dialog.vue'
import ReplaceVerifierDialog from '@/views/verification/replace-verifier-dialog.vue'

const store = useVuex()
const route = useRoute()
const router = useRouter()
const submission_id = computed(() => route.params.id)

const currentTab = ref('users')
const docHtml = ref('<p></p>')
const docFilepath = ref('')

const isDecisionVisible = ref(false)
const decisionMode = ref('approve')
const isReplaceDialogVisible = ref(false)
const replaceTargetStage = ref(null)

const openReplaceDialog = (stage = null) => {
  replaceTargetStage.value = stage
  isReplaceDialogVisible.value = true
}

const isVersionPreviewOpen = ref(false)
const previewVersion = ref(null)

const openVersionPreview = ver => {
  previewVersion.value = ver
  isVersionPreviewOpen.value = true
}

const statuses = [
  { icon: 'tabler-file-text', type: 'DRAFT', display: 'Draf', color: 'secondary' },
  { icon: 'tabler-clock', type: 'POSTED', display: 'Menunggu Verifikasi', color: 'warning' },
  { icon: 'tabler-edit', type: 'REVISION', display: 'Perlu Revisi', color: 'warning' },
  { icon: 'tabler-check', type: 'APPROVED', display: 'Disetujui Penuh', color: 'info' },
  { icon: 'tabler-archive', type: 'PUBLISHED', display: 'Diterbitkan', color: 'success' },
  { icon: 'tabler-x', type: 'REJECTED', display: 'Ditolak', color: 'error' },
]

const getStatus = type => {
  if (!type) return { display: '-', color: 'secondary' }
  const found = statuses.find(s => s.type === type)
  if (found) return found

  const match = String(type).match(/^TAHAP_(\d+)_DISETUJUI$/i)
  if (match) {
    return {
      display: `Tahap ${match[1]} Disetujui`,
      color: 'success',
    }
  }

  return {
    display: String(type).replace(/_/g, ' '),
    color: 'primary',
  }
}

const submission = computed(() => store.state.submission.report)
const loading = computed(() => store.state.submission.loading.report)
const tracking = computed(() => store.state.verification.tracking)
const tracking_loading = computed(() => store.state.verification.loading.tracking)
const versionsLoading = computed(() => store.state.submission.loading.versions)

const submissionAttachments = computed(() => {
  const list = submission.value?.attachments
  if (Array.isArray(list) && list.length > 0) return list
  if (submission.value?.is_attachment && submission.value?.filepath_attachment) {
    return [{
      id: null,
      filename: submission.value.filepath_attachment,
      filepath: submission.value.filepath_attachment,
    }]
  }

  return []
})

const activeDocumentFilepath = computed(() => docFilepath.value || submission.value?.filepath || '')

const officialPdfPath = computed(() => {
  const fp = activeDocumentFilepath.value
  if (!fp) return ''

  return submission.value?.status === 'PUBLISHED' || fp.toLowerCase().endsWith('.pdf') ? fp : ''
})

const signatureInfo = computed(() => {
  const data = submission.value
  if (!data || !['APPROVED', 'PUBLISHED'].includes(data.status)) return null

  const verifications = Array.isArray(data.verifications) ? [...data.verifications] : []
  verifications.sort((a, b) => Number(b.stage || 0) - Number(a.stage || 0))
  const signer = verifications.find(v => v.status === 'APPROVED' && v.verifier)?.verifier
  if (!signer) return null

  const signerName = [signer.gelar_dpn, signer.nama, signer.gelar_blk].filter(Boolean).join(' ')
  const dateRaw = data.published_at || data.updated_at || data.pickup_plan

  return {
    signerName,
    signerNip: signer.nip || '-',
    signerRole: signer.staff || getRoleMeta(signer).label,
    tteLink: signer.tte_link || '',
    title: data.title || '',
    code: data.code || '-',
    dateText: dateRaw ? formatTanggal(dateRaw) : '-',
    documentId: data.id,
  }
})

const documentVersions = computed(() => {
  const fromStore = store.state.submission.versions
  if (Array.isArray(fromStore) && fromStore.length > 0) return fromStore

  return Array.isArray(submission.value?.versions) ? submission.value.versions : []
})

const rejectRemarks = computed(() => {
  return submission.value?.logs?.find(l => l.status === 'REJECTED')?.reject_remarks || ''
})

const revisionRemarks = computed(() => {
  return submission.value?.logs?.find(l => l.status === 'REVISION')?.reject_remarks || ''
})

const trackingSubtitle = computed(() => {
  const steps = tracking.value?.steps || []
  if (steps.length > 0) {
    return `Tahapan: ${steps.map(s => s.name).join(' → ')}`
  }

  return 'Pantau tahap peninjauan naskah surat secara berantai'
})

const canEditSubmission = computed(() => {
  if (!submission.value) return false
  if (!['DRAFT', 'REVISION'].includes(submission.value.status)) return false
  if (isAdmin()) return true
  const me = getCurrentUser()
  if (!me) return false

  return submission.value.creator_id === me.id || submission.value.creator?.nip === me.nip
})

const isSelfSubmission = computed(() => {
  const currentUser = getCurrentUser()
  if (!currentUser || !submission.value) return false

  return (
    (currentUser.id && submission.value.creator_id === currentUser.id) ||
    (currentUser.nip && submission.value.creator?.nip === currentUser.nip)
  )
})

const currentVerificationRow = computed(() => {
  const list = submission.value?.verifications
  if (!Array.isArray(list)) return null
  const stage = Number(submission.value?.current_stage || 1)

  return list.find(v => Number(v.stage) === stage) || null
})

const needsReplacementCurrentStage = computed(() => {
  if (!submission.value || submission.value.status !== 'POSTED') return false

  return currentVerificationRow.value?.status === 'NEEDS_REPLACEMENT'
})

const anyNeedsReplacement = computed(() => {
  const list = submission.value?.verifications
  if (!Array.isArray(list)) return false

  return list.some(v => v.status === 'NEEDS_REPLACEMENT')
})

const canAdminManageVerifiers = computed(() => {
  if (!isAdmin() || !submission.value) return false
  if (!['DRAFT', 'POSTED', 'REVISION'].includes(submission.value.status)) return false
  const list = submission.value?.verifications

  return Array.isArray(list) && list.some(v => v.status !== 'APPROVED')
})

// Active verifier authorization check
const canVerify = computed(() => {
  if (!submission.value) return false
  if (submission.value.status !== 'POSTED') return false

  // Terkunci secara ketat bila tahap aktif masih menunggu Admin menunjuk verifikator pengganti
  if (needsReplacementCurrentStage.value) return false

  // Pengusul tidak bisa memverifikasi pengajuan miliknya sendiri di tahap mana pun
  if (isSelfSubmission.value) return false

  // Admin dapat memverifikasi pengajuan pegawai lain
  if (isAdmin()) return true

  const me = getCurrentUser()
  if (me?.id && currentVerificationRow.value?.verifier_id === me.id && currentVerificationRow.value?.status === 'PENDING') {
    return true
  }

  // Check if current user is assigned to submission's current_stage
  const myStages = getVerifierStages()
  const stage = submission.value.current_stage || 1
  return myStages.includes(stage)
})

const handleBack = () => {
  if (window.history.length > 2) {
    router.back()
  } else {
    router.push('/submission')
  }
}

const openDecision = mode => {
  decisionMode.value = mode
  isDecisionVisible.value = true
}

const fetchSubmission = async id => {
  if (!id) return
  docHtml.value = '<p></p>'
  docFilepath.value = ''

  const report = await store.dispatch('submission/GetReport', id)
  if (!report) return

  await Promise.all([
    store.dispatch('verification/GetTracking', id),
    store.dispatch('submission/FetchSubmissionVersions', id),
  ])

  // Fetch Word document content
  try {
    const docData = await store.dispatch('submission/FetchSubmissionDocument', id)
    if (docData) {
      if (docData.html) docHtml.value = docData.html
      if (docData.filepath) docFilepath.value = docData.filepath
    }
  } catch (err) {
    console.warn('Could not load doc content:', err)
  }
}

// Watch dialog close to auto-refresh data
watch(isDecisionVisible, visible => {
  if (!visible && submission_id.value) {
    fetchSubmission(submission_id.value)
  }
})

watch(submission_id, id => {
  fetchSubmission(id)
})

onMounted(() => {
  fetchSubmission(submission_id.value)
})

onBeforeUnmount(() => {
  store.commit('submission/SET_REPORT', '')
  store.commit('submission/SET_VERSIONS', [])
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

.sticky-sidebar {
  position: sticky;
  z-index: 9;
  inset-block-start: 80px;
  transition: all 0.3s ease-in-out;
}
</style>
