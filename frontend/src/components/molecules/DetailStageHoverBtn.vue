<template>
  <VMenu
    open-on-hover
    :open-delay="120"
    :close-delay="150"
    :close-on-content-click="true"
    location="bottom end"
    offset="6"
    max-width="600"
  >
    <template #activator="{ props: menuProps }">
      <IconBtn
        v-bind="menuProps"
        :to="to"
        aria-label="Lihat Detail &amp; Ringkasan Tahapan"
      >
        <VIcon icon="tabler-eye" />
      </IconBtn>
    </template>

    <VCard
      elevation="8"
      class="detail-stage-popover border"
    >
      <div class="d-flex align-start justify-space-between gap-3 px-4 pt-3 pb-2">
        <div style="min-inline-size: 0;">
          <div class="d-flex align-center flex-wrap gap-2 mb-1">
            <ChipSubmissionStatus
              :status="item?.status"
              size="x-small"
            />
            <span class="popover-meta text-medium-emphasis">
              {{ stageSummary }}
            </span>
          </div>
          <div class="text-body-2 font-weight-semibold text-high-emphasis text-wrap">
            {{ item?.title || 'Detail Pengajuan' }}
          </div>
          <div class="popover-meta text-medium-emphasis">
            {{ item?.type || 'Naskah Dinas' }}
          </div>
        </div>

        <RouterLink
          :to="to"
          class="popover-meta font-weight-medium text-primary text-no-wrap flex-shrink-0 pt-1"
        >
          Buka detail →
        </RouterLink>
      </div>

      <VDivider />

      <div class="px-4 py-3">
        <VAlert
          v-if="item?.status === 'DRAFT'"
          variant="tonal"
          color="secondary"
          density="compact"
          class="mb-3"
        >
          Draf belum diajukan ke alur verifikasi. Posting pengajuan untuk memulai Tahap 1.
        </VAlert>

        <VerificationStepper
          :steps="resolvedSteps"
          compact
        />
      </div>
    </VCard>
  </VMenu>
</template>

<script setup>
const props = defineProps({
  item: {
    type: Object,
    required: true,
  },
  to: {
    type: [String, Object],
    required: true,
  },
})

const DEFAULT_STAGES = [
  { stage: 1, name: 'Verifikasi Unit' },
  { stage: 2, name: 'Verifikasi Bagian Umum' },
  { stage: 3, name: 'Verifikasi Pimpinan' },
]

const resolvedSteps = computed(() => {
  if (Array.isArray(props.item?.verification_steps) && props.item.verification_steps.length > 0) {
    return props.item.verification_steps
  }

  const totalStages = Number(props.item?.total_stages) || 3
  const currentStage = Number(props.item?.current_stage) || 1
  const status = props.item?.status || 'DRAFT'
  const rawVerifs = Array.isArray(props.item?.verifications) ? props.item.verifications : []

  return Array.from({ length: totalStages }, (_, idx) => {
    const st = idx + 1
    const v = rawVerifs.find(x => Number(x.stage) === st)
    const fallbackName = DEFAULT_STAGES.find(d => d.stage === st)?.name || `Tahap ${st}`

    let state = 'PENDING'
    if (v?.status === 'APPROVED') state = 'DONE'
    else if (v?.status === 'REVISION') state = 'REVISION'
    else if (v?.status === 'REJECTED') state = 'REJECTED'
    else if (v?.status === 'NEEDS_REPLACEMENT') state = 'NEEDS_REPLACEMENT'
    else if (status === 'REVISION' && currentStage === st) state = 'REVISION'
    else if (status === 'REJECTED' && currentStage === st) state = 'REJECTED'
    else if (['APPROVED', 'PUBLISHED'].includes(status) && st <= totalStages) state = 'DONE'
    else if (status !== 'DRAFT' && st < currentStage) state = 'DONE'
    else if (status === 'POSTED' && st === currentStage) state = 'CURRENT'

    const acted = ['DONE', 'REVISION', 'REJECTED'].includes(state)
    const creatorId = props.item?.creator_id || props.item?.creator?.id
    const rawCandidates = state === 'NEEDS_REPLACEMENT'
      ? []
      : (Array.isArray(v?.candidate_verifiers) && v.candidate_verifiers.length > 0
          ? v.candidate_verifiers
          : (v?.verifier ? [v.verifier] : []))
    const verifiers = creatorId
      ? rawCandidates.filter(u => u && u.id !== creatorId)
      : rawCandidates

    return {
      stage: st,
      name: v?.stage_name || fallbackName,
      state,
      verifiers,
      acted_by: acted ? (v?.acted_by || v?.verifier || null) : null,
      acted_at: acted ? (v?.acted_at || v?.updated_at || null) : null,
      remarks: state === 'REJECTED' || state === 'REVISION' ? v?.remarks : null,
    }
  })
})

const stageSummary = computed(() => {
  const total = resolvedSteps.value.length || 3
  const current = Number(props.item?.current_stage) || 1
  const status = props.item?.status

  if (status === 'DRAFT') return 'Belum diajukan'
  if (status === 'APPROVED') return `Seluruh ${total} tahap disetujui`
  if (status === 'PUBLISHED') return 'Dokumen resmi diterbitkan'
  if (status === 'REJECTED') return `Ditolak di Tahap ${current}`
  if (status === 'REVISION') return `Revisi di Tahap ${current}`

  return `Tahap ${current} dari ${total}`
})
</script>

<style lang="scss" scoped>
.detail-stage-popover {
  inline-size: min(580px, calc(100vw - 24px));
}

.popover-meta {
  font-size: 0.75rem;
  line-height: 1.35;
}
</style>
