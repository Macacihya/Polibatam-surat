<template>
  <div
    class="verification-stepper"
    :class="{ 'is-compact': compact }"
    role="list"
  >
    <div
      v-for="step in steps"
      :key="step.stage"
      class="vs-step"
      :class="`is-${step.state.toLowerCase()}`"
      role="listitem"
    >
      <div class="vs-marker">
        <VAvatar
          :color="meta(step.state).color"
          :variant="step.state === 'PENDING' ? 'tonal' : 'flat'"
          :size="compact ? 32 : 40"
        >
          <VIcon
            :icon="meta(step.state).icon"
            :size="compact ? 18 : 22"
          />
        </VAvatar>
      </div>

      <div class="vs-body">
        <div :class="compact ? 'vs-stage-tag text-medium-emphasis' : 'text-overline'">
          Tahap {{ step.stage }}
        </div>
        <div :class="compact ? 'text-body-2 font-weight-semibold text-high-emphasis' : 'text-body-1 font-weight-medium'">
          {{ step.name }}
        </div>

        <VChip
          :size="compact ? 'x-small' : 'small'"
          label
          class="mt-1"
          :color="meta(step.state).color"
        >
          {{ meta(step.state).label }}
        </VChip>

        <div
          class="mt-2 text-medium-emphasis text-wrap"
          :class="compact ? 'vs-meta-text' : 'text-caption'"
        >
          <template v-if="step.state === 'DONE' || step.state === 'REJECTED' || step.state === 'REVISION'">
            {{ step.state === 'DONE' ? 'Disetujui' : step.state === 'REVISION' ? 'Diminta revisi' : 'Ditolak' }} oleh {{ capitalize(step.acted_by?.nama) }}
            <br>
            {{ formatCalendar(step.acted_at) }}
          </template>
          <template v-else-if="step.state === 'CURRENT'">
            Menunggu: {{ names(step.verifiers) }}
          </template>
          <template v-else-if="step.state === 'NEEDS_REPLACEMENT'">
            Menunggu Admin menunjuk verifikator pengganti
          </template>
          <template v-else>
            Belum diproses
          </template>
        </div>

        <div
          v-if="(step.state === 'REJECTED' || step.state === 'REVISION') && step.remarks"
          :class="[compact ? 'vs-meta-text mt-1' : 'text-caption mt-1', step.state === 'REVISION' ? 'text-warning' : 'text-error']"
        >
          Catatan: {{ step.remarks }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  // [{ stage, name, state: DONE|CURRENT|PENDING|REJECTED, verifiers[], acted_by, acted_at, remarks }]
  steps: {
    type: Array,
    default: () => [],
  },
  compact: {
    type: Boolean,
    default: false,
  },
})

const STATE_META = {
  DONE: { color: 'success', icon: 'tabler-check', label: 'Selesai' },
  CURRENT: { color: 'warning', icon: 'tabler-clock', label: 'Sedang diproses' },
  NEEDS_REPLACEMENT: { color: 'error', icon: 'tabler-user-exclamation', label: 'Perlu Pengganti' },
  REVISION: { color: 'warning', icon: 'tabler-edit', label: 'Perlu Revisi' },
  PENDING: { color: 'secondary', icon: 'tabler-circle-dashed', label: 'Menunggu giliran' },
  REJECTED: { color: 'error', icon: 'tabler-x', label: 'Ditolak' },
}

const meta = state => STATE_META[state] || STATE_META.PENDING

const capitalize = name => (name || '-')
  .toLowerCase()
  .split(' ')
  .map(w => w.charAt(0).toUpperCase() + w.slice(1))
  .join(' ')

const names = (verifiers = []) => verifiers.length
  ? verifiers.map(v => capitalize(v.nama)).join(', ')
  : 'Belum ada verifikator'
</script>

<style lang="scss" scoped>
.verification-stepper {
  display: flex;
  gap: 0;
}

.vs-step {
  position: relative;
  flex: 1 1 0;
  padding-inline: 0.5rem;
  text-align: center;

  // garis penghubung ke tahap berikutnya
  &:not(:last-child)::after {
    position: absolute;
    block-size: 2px;
    content: "";
    inset-block-start: 20px;
    inset-inline: calc(50% + 28px) calc(-50% + 28px);
    background: rgba(var(--v-border-color), var(--v-border-opacity));
  }

  &.is-done:not(:last-child)::after {
    background: rgb(var(--v-theme-success));
  }
}

.vs-marker {
  display: flex;
  justify-content: center;
  margin-block-end: 0.75rem;
}

.vs-body {
  min-inline-size: 0;
}

.vs-stage-tag {
  font-size: 0.72rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  line-height: 1.3;
  text-transform: uppercase;
}

.vs-meta-text {
  font-size: 0.75rem;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.verification-stepper.is-compact {
  .vs-step {
    padding-inline: 0.375rem;

    &:not(:last-child)::after {
      inset-block-start: 16px;
      inset-inline: calc(50% + 22px) calc(-50% + 22px);
    }
  }

  .vs-marker {
    margin-block-end: 0.5rem;
  }
}

@media (max-width: 599px) {
  .verification-stepper {
    flex-direction: column;
  }

  .vs-step {
    display: flex;
    gap: 1rem;
    padding-block-end: 1.5rem;
    padding-inline: 0;
    text-align: start;

    &:not(:last-child)::after {
      block-size: auto;
      inline-size: 2px;
      inset-block: 48px -4px;
      inset-inline: 19px auto;
    }
  }

  .vs-marker {
    margin-block-end: 0;
  }

  .verification-stepper.is-compact .vs-step {
    padding-block-end: 1rem;

    &:not(:last-child)::after {
      inset-block: 38px -2px;
      inset-inline: 15px auto;
    }
  }
}
</style>
