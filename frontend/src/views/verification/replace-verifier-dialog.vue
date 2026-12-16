<template>
  <VDialog
    :model-value="props.isDialogVisible"
    max-width="560"
    persistent
    @update:model-value="val => { if (!val) handleClose() }"
  >
    <DialogCloseBtn @click="handleClose" />

    <VCard :loading="saving">
      <VCardTitle class="pt-5 px-6">
        Tunjuk Verifikator Pengganti
      </VCardTitle>
      <VCardSubtitle class="px-6 pb-2 text-wrap">
        {{ props.submission?.title || '-' }}
      </VCardSubtitle>

      <VDivider />

      <VCardText>
        <VAlert
          variant="tonal"
          color="info"
          density="compact"
          icon="tabler-shield-check"
          class="mb-4"
        >
          Pengusul (<strong>{{ props.submission?.creator?.nama || '-' }}</strong>) otomatis dikecualikan dari daftar agar tidak bisa memverifikasi suratnya sendiri. Penunjukan ini hanya berlaku untuk surat ini.
        </VAlert>

        <VForm
          ref="refForm"
          validate-on="submit lazy"
          @submit.prevent="handleSubmit"
        >
          <VRow>
            <VCol cols="12">
              <AppSelect
                v-model="selectedStage"
                label="Tahap Verifikasi*"
                :items="stageOptions"
                item-title="label"
                item-value="stage"
                :rules="[requiredValidator]"
              />
            </VCol>

            <VCol cols="12">
              <AppAutocomplete
                v-model="selectedVerifierId"
                v-model:search="userSearch"
                label="Pilih Pegawai Pengganti*"
                placeholder="Cari nama atau NIP pegawai..."
                :items="userOptions"
                :loading="loadingUsers"
                item-title="label"
                item-value="id"
                clearable
                no-filter
                :rules="[requiredValidator]"
              />
            </VCol>
          </VRow>

          <div class="d-flex justify-end gap-3 mt-6">
            <VBtn
              variant="tonal"
              color="secondary"
              :disabled="saving"
              @click="handleClose"
            >
              Batal
            </VBtn>
            <VBtn
              type="submit"
              color="primary"
              :loading="saving"
            >
              Simpan Verifikator Pengganti
            </VBtn>
          </div>
        </VForm>
      </VCardText>
    </VCard>
  </VDialog>
</template>

<script setup>
import axiosInstance from '@/utils/axios'

const props = defineProps({
  isDialogVisible: {
    type: Boolean,
    required: true,
  },
  submission: {
    type: Object,
    default: null,
  },
  defaultStage: {
    type: Number,
    default: null,
  },
})

const emit = defineEmits(['update:isDialogVisible', 'replaced'])

const store = useVuex()
const refForm = ref(null)
const selectedStage = ref(null)
const selectedVerifierId = ref(null)
const userSearch = ref('')
const userOptions = ref([])
const loadingUsers = ref(false)
const selectedUserOption = ref(null)
const lastFetchedKeyword = ref(null)

const saving = computed(() => store.state.submission.loading.form)

const stageOptions = computed(() => {
  const list = Array.isArray(props.submission?.verifications) ? props.submission.verifications : []

  return list
    .filter(v => v.status !== 'APPROVED')
    .map(v => ({
      stage: v.stage,
      status: v.status,
      label: `Tahap ${v.stage}: ${v.stage_name || `Tahap ${v.stage}`}${v.status === 'NEEDS_REPLACEMENT' ? ' (Perlu Pengganti)' : ''}`,
    }))
})

const formatUser = u => {
  const fullName = [u.gelar_dpn, u.nama, u.gelar_blk].filter(Boolean).join(' ')

  return {
    id: u.id || u.nip,
    label: `${fullName} (${u.nip})${u.unit ? ` — ${u.unit}` : ''}`,
  }
}

watch(selectedVerifierId, val => {
  if (!val) {
    selectedUserOption.value = null

    return
  }
  const found = userOptions.value.find(o => o.id === val)
  if (found) selectedUserOption.value = found
})

const fetchCandidates = async (keyword = '') => {
  const normalized = (keyword || '').trim()
  loadingUsers.value = true
  lastFetchedKeyword.value = normalized
  try {
    const res = await axiosInstance({
      url: '/user',
      method: 'GET',
      params: {
        page: 1,
        page_size: 30,
        is_active: true,
        search: normalized || undefined,
      },
    })
    const creatorId = props.submission?.creator_id || props.submission?.creator?.id
    const creatorNip = props.submission?.creator?.nip
    const rows = (res.data?.data || [])
      .filter(u => u.id !== creatorId && u.nip !== creatorNip)
      .map(formatUser)

    if (selectedUserOption.value && !rows.some(r => r.id === selectedUserOption.value.id)) {
      rows.unshift(selectedUserOption.value)
    }
    userOptions.value = rows
  } catch {
    // Abaikan error fetch kandidat
  } finally {
    loadingUsers.value = false
  }
}

watchDebounced(userSearch, val => {
  if (!props.isDialogVisible) return
  const trimmed = (val || '').trim()
  const active = userOptions.value.find(o => o.id === selectedVerifierId.value) || selectedUserOption.value
  if (active && trimmed === active.label) return
  if (trimmed === lastFetchedKeyword.value) return
  fetchCandidates(trimmed)
}, { debounce: 350 })

watch(() => props.isDialogVisible, visible => {
  if (!visible) {
    lastFetchedKeyword.value = null

    return
  }

  refForm.value?.resetValidation()
  selectedVerifierId.value = null
  selectedUserOption.value = null
  userSearch.value = ''

  const list = stageOptions.value
  const needsStage = list.find(s => s.status === 'NEEDS_REPLACEMENT')?.stage
  const preferred = props.defaultStage && list.some(s => s.stage === props.defaultStage)
    ? props.defaultStage
    : null
  selectedStage.value = preferred || needsStage || props.submission?.current_stage || list[0]?.stage || 1

  fetchCandidates('')
})

const handleClose = () => {
  emit('update:isDialogVisible', false)
}

const handleSubmit = async () => {
  const res = await refForm.value?.validate()
  if (!res?.valid || !props.submission?.id) return

  const updated = await store.dispatch('submission/ReplaceStageVerifier', {
    submission_id: props.submission.id,
    stage: selectedStage.value,
    verifier_id: selectedVerifierId.value,
  })

  if (updated) {
    emit('replaced', updated)
    handleClose()
  }
}
</script>
