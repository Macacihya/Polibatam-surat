<script setup>
const props = defineProps({
  isDialogVisible: { type: Boolean, required: true },
  mode: { type: String, default: 'approve' }, // 'approve' | 'revision' | 'reject'
  submission: { type: Object, default: null },
})

const emit = defineEmits(['update:isDialogVisible', 'decided'])

const store = useVuex()
const remarks = ref('')
const loading = computed(() => store.state.verification.loading.action)
const isReject = computed(() => props.mode === 'reject')
const isRevision = computed(() => props.mode === 'revision')

const dialogMeta = computed(() => {
  if (isRevision.value) {
    return {
      title: 'Minta Revisi Surat',
      description: 'Surat akan dikembalikan ke pengusul dengan status Perlu Revisi agar dapat diperbaiki dan diajukan kembali.',
      label: 'Catatan revisi yang harus diperbaiki*',
      placeholder: 'Tuliskan bagian dokumen atau data yang perlu diperbaiki pengusul...',
      btnText: 'Kirim Permintaan Revisi',
      color: 'warning',
      icon: 'tabler-edit',
    }
  }
  if (isReject.value) {
    return {
      title: 'Tolak Permanen Surat',
      description: 'Surat akan ditandai Ditolak secara permanen oleh verifikator dan tidak dapat diajukan ulang.',
      label: 'Alasan penolakan*',
      placeholder: 'Tuliskan alasan penolakan surat...',
      btnText: 'Tolak Permanen',
      color: 'error',
      icon: 'tabler-x',
    }
  }
  return {
    title: 'Setujui Surat',
    description: 'Surat akan diteruskan ke tahap berikutnya (atau selesai jika ini tahap terakhir).',
    label: 'Catatan persetujuan (opsional)',
    placeholder: 'Tambahkan catatan jika diperlukan...',
    btnText: 'Setujui',
    color: 'success',
    icon: 'tabler-check',
  }
})

// Catatan wajib saat meminta revisi atau menolak, opsional saat menyetujui
const remarksRules = computed(() => {
  if (isRevision.value) return [v => !!v?.trim() || 'Catatan revisi wajib diisi']
  if (isReject.value) return [v => !!v?.trim() || 'Alasan penolakan wajib diisi']
  return []
})

const formRef = ref(null)

watch(() => props.isDialogVisible, visible => {
  if (visible) {
    remarks.value = ''
    formRef.value?.resetValidation()
  }
})

const handleSubmit = async () => {
  const { valid } = await formRef.value.validate()
  if (!valid) return

  const done = await store.dispatch('verification/Decide', {
    id: props.submission.id,
    decision: props.mode,
    remarks: remarks.value.trim(),
    stage: props.submission?.current_stage,
  })

  if (done) {
    emit('decided', props.mode)
  }
  // Tutup dialog juga bila ternyata sudah diputuskan verifikator lain agar user melihat daftar terbaru
  if (done || store.state.verification.lastConflict) {
    emit('update:isDialogVisible', false)
  }
}
</script>

<template>
  <VDialog
    max-width="560"
    :model-value="props.isDialogVisible"
    @update:model-value="val => emit('update:isDialogVisible', val)"
  >
    <DialogCloseBtn @click="emit('update:isDialogVisible', false)" />

    <VCard class="px-2 py-5">
      <VCardText class="pt-3">
        <h6 class="text-lg font-weight-medium mb-2">
          {{ dialogMeta.title }}
        </h6>

        <p class="mb-1 text-medium-emphasis">
          {{ submission?.title }}
        </p>
        <p class="mb-5">
          {{ dialogMeta.description }}
        </p>

        <VForm
          ref="formRef"
          validate-on="submit lazy"
          @submit.prevent="handleSubmit"
        >
          <AppTextarea
            v-model="remarks"
            :label="dialogMeta.label"
            :placeholder="dialogMeta.placeholder"
            :rules="remarksRules"
            class="mb-4"
          />

          <div class="d-flex justify-end flex-wrap gap-3">
            <VBtn
              color="secondary"
              variant="tonal"
              :disabled="loading"
              @click="emit('update:isDialogVisible', false)"
            >
              Batal
            </VBtn>

            <VBtn
              type="submit"
              :color="dialogMeta.color"
              :loading="loading"
            >
              {{ dialogMeta.btnText }}
              <VIcon
                end
                :icon="dialogMeta.icon"
              />
            </VBtn>
          </div>
        </VForm>
      </VCardText>
    </VCard>
  </VDialog>
</template>
