<template>
  <div>
    <!-- BANNER CATATAN PENOLAKAN -->
    <div
      v-if="submission?.status === 'REJECTED' && (rejectRemarks || submission?.logs?.[0]?.reject_remarks)"
      class="mb-5"
    >
      <VAlert
        type="error"
        variant="tonal"
        prominent
      >
        <template #title>
          <span class="font-weight-bold">Pengajuan Ditolak oleh Verifikator</span>
        </template>
        <div class="text-body-2 mt-1">
          <strong>Catatan:</strong> {{ rejectRemarks || submission?.logs?.[0]?.reject_remarks }}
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
          subtitle="Pantau tahap peninjauan naskah surat oleh Urusan Administrasi, Wakil Direktur, dan Direktur"
        >
          <VCardText>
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
                  <span class="text-truncate" style="max-width: 480px;">
                    {{ submission?.title || 'Detail Pengajuan SK' }}
                  </span>
                </VCardTitle>
                <VCardSubtitle>
                  {{ submission?.type || 'Surat Keputusan' }} • Dibuat {{ formatCalendar(submission?.created_at) }}
                </VCardSubtitle>
              </div>

              <!-- ACTION BUTTONS: KEMBALI & (SETUJUI / TOLAK UNTUK VERIFIKATOR AKTIF) -->
              <div class="d-flex align-center gap-2 flex-wrap">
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
            <!-- INFO RINGKAS PENGAJUAN -->
            <VRow class="mb-4">
              <VCol
                cols="12"
                sm="6"
                md="3"
              >
                <p class="text-caption text-medium-emphasis mb-1">Jenis Surat</p>
                <p class="text-body-1 font-weight-medium">{{ submission?.type || '-' }}</p>
              </VCol>
              <VCol
                cols="12"
                sm="6"
                md="3"
              >
                <p class="text-caption text-medium-emphasis mb-1">Rencana Pengambilan / Terbit</p>
                <p class="text-body-1 font-weight-medium">{{ formatTanggal(submission?.pickup_plan) }}</p>
              </VCol>
              <VCol
                cols="12"
                sm="6"
                md="3"
              >
                <p class="text-caption text-medium-emphasis mb-1">Diajukan Pada</p>
                <p class="text-body-1 font-weight-medium">{{ formatCalendar(submission?.created_at) }}</p>
              </VCol>
              <VCol
                cols="12"
                sm="6"
                md="3"
              >
                <p class="text-caption text-medium-emphasis mb-1">Terakhir Diperbarui</p>
                <p class="text-body-1 font-weight-medium">{{ formatCalendar(submission?.updated_at) }}</p>
              </VCol>
            </VRow>

            <!-- BERKAS LAMPIRAN JIKA ADA -->
            <div
              v-if="submission?.is_attachment && submission?.filepath_attachment"
              class="mb-6 pa-3 bg-grey-50 rounded border d-flex align-center justify-space-between"
            >
              <div class="d-flex align-center gap-2">
                <VIcon
                  icon="tabler-paperclip"
                  color="primary"
                />
                <span class="text-subtitle-2 font-weight-medium">Berkas Lampiran Pendukung Tersedia</span>
              </div>
              <VBtn
                size="small"
                variant="tonal"
                color="primary"
                :href="submission.filepath_attachment"
                target="_blank"
                prepend-icon="tabler-download"
              >
                Unduh Lampiran
              </VBtn>
            </div>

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
                <div v-if="submission?.template?.title" class="d-flex align-center gap-2">
                  <VChip
                    size="small"
                    color="primary"
                    variant="outlined"
                  >
                    Format Template: {{ submission.template.title }}
                  </VChip>
                </div>
              </div>

              <!-- Komponen WordDocumentEditor Readonly -->
              <WordDocumentEditor
                :model-value="docHtml"
                :readonly="true"
                :filepath="docFilepath || submission?.filepath || ''"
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
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useVuex } from '@/utils/vuex'
import { formatCalendar, formatTanggal, getVerifierStages, isAdmin } from '@/utils/utils'
import WordDocumentEditor from '@/components/organisms/submission/WordDocumentEditor.vue'
import VerificationDecisionDialog from '@/views/verification/verification-decision-dialog.vue'

const store = useVuex()
const route = useRoute()
const router = useRouter()
const submission_id = computed(() => route.params.id)

const currentTab = ref('users')
const docHtml = ref('<p></p>')
const docFilepath = ref('')

const isDecisionVisible = ref(false)
const decisionMode = ref('approve')

const statuses = [
  { icon: 'tabler-file-text', type: 'DRAFT', display: 'Draf', color: 'secondary' },
  { icon: 'tabler-clock', type: 'POSTED', display: 'Menunggu Verifikasi', color: 'warning' },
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

const rejectRemarks = computed(() => {
  return submission.value?.logs?.find(l => l.status === 'REJECTED')?.reject_remarks || ''
})

// Active verifier authorization check
const canVerify = computed(() => {
  if (!submission.value) return false
  if (submission.value.status !== 'POSTED') return false

  // Admin always has bypass authorization
  if (isAdmin()) return true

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
  await store.dispatch('submission/GetReport', id)
  await store.dispatch('verification/GetTracking', id)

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
