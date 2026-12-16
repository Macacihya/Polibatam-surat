<template>
  <VDialog
    :model-value="props.isOpen"
    max-width="560"
    persistent
    @update:model-value="val => { if (!val) handleClose() }"
  >
    <DialogCloseBtn @click="handleClose" />

    <VCard :loading="loading">
      <VCardText class="pt-6">
        <div class="text-center mb-6">
          <h4 class="text-h4 mb-1">
            {{ isEdit ? 'Edit Unit Kerja' : 'Tambah Unit Kerja' }}
          </h4>
          <p class="text-body-2 text-medium-emphasis mb-0">
            {{ isEdit ? 'Perbarui nama unit dan penugasan Kepala Unit' : 'Tambahkan unit kerja baru dan pilih Kepala Unit' }}
          </p>
        </div>

        <VForm
          ref="refForm"
          validate-on="submit lazy"
          @submit.prevent="handleSubmit"
        >
          <VRow>
            <VCol cols="12">
              <AppTextField
                v-model="form.name"
                label="Nama Unit Kerja*"
                placeholder="Contoh: Jurusan Teknik Informatika"
                :rules="[requiredValidator]"
              />
            </VCol>

            <VCol cols="12">
              <AppAutocomplete
                v-model="form.leader_id"
                v-model:search="leaderSearch"
                label="Kepala Unit"
                placeholder="Cari nama atau NIP pegawai..."
                :items="leaderOptions"
                :loading="loadingLeaders"
                item-title="label"
                item-value="id"
                clearable
                no-filter
                hint="Kepala Unit otomatis mendapat akses verifikasi Tahap 1 untuk pengajuan dari unit ini"
                persistent-hint
              />
            </VCol>
          </VRow>

          <div class="d-flex justify-end gap-3 mt-6">
            <VBtn
              variant="tonal"
              color="secondary"
              :disabled="loading"
              @click="handleClose"
            >
              Batal
            </VBtn>
            <VBtn
              type="submit"
              color="primary"
              :loading="loading"
            >
              {{ isEdit ? 'Simpan Perubahan' : 'Tambah Unit' }}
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
  isOpen: {
    type: Boolean,
    required: true,
  },
  unitData: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['handleClose'])

const store = useVuex()
const refForm = ref(null)
const leaderOptions = ref([])
const loadingLeaders = ref(false)
const leaderSearch = ref('')
const selectedLeaderOption = ref(null)
const lastFetchedKeyword = ref(null)

const form = ref({
  name: '',
  leader_id: null,
})

const isEdit = computed(() => Boolean(props.unitData?.id))
const loading = computed(() => store.state.unit.loading.form)

const formatUserOption = u => {
  const fullName = [u.gelar_dpn, u.nama, u.gelar_blk].filter(Boolean).join(' ')

  return {
    id: u.id || u.nip,
    label: `${fullName} (${u.nip})${u.unit ? ` — ${u.unit}` : ''}`,
  }
}

watch(() => form.value.leader_id, newId => {
  if (!newId) {
    selectedLeaderOption.value = null
    return
  }
  const found = leaderOptions.value.find(o => o.id === newId)
  if (found) {
    selectedLeaderOption.value = found
  }
})

const fetchLeaders = async (keyword = '') => {
  const normalizedKeyword = (keyword || '').trim()
  loadingLeaders.value = true
  lastFetchedKeyword.value = normalizedKeyword
  try {
    const res = await axiosInstance({
      url: '/user',
      method: 'GET',
      params: {
        page: 1,
        page_size: 30,
        search: normalizedKeyword || undefined,
      },
    })
    const rows = (res.data?.data || []).map(formatUserOption)

    // Pertahankan leader terpilih agar label tetap tampil walau tidak di halaman pencarian saat ini
    const activeLeader = selectedLeaderOption.value
      || (props.unitData?.leader && form.value.leader_id === (props.unitData.leader.id || props.unitData.leader.nip)
        ? formatUserOption(props.unitData.leader)
        : null)

    if (activeLeader && !rows.some(r => r.id === activeLeader.id)) {
      rows.unshift(activeLeader)
    }

    leaderOptions.value = rows
  } catch (error) {
    // Abaikan jika gagal memuat kandidat leader
  } finally {
    loadingLeaders.value = false
  }
}

watchDebounced(leaderSearch, val => {
  if (!props.isOpen) return

  const trimmed = (val || '').trim()
  const activeOption = leaderOptions.value.find(o => o.id === form.value.leader_id) || selectedLeaderOption.value
  if (activeOption && trimmed === activeOption.label) return
  if (trimmed === lastFetchedKeyword.value) return

  fetchLeaders(trimmed)
}, { debounce: 350 })

watch(() => props.isOpen, open => {
  if (!open) {
    lastFetchedKeyword.value = null
    return
  }

  refForm.value?.resetValidation()
  leaderSearch.value = ''

  if (props.unitData) {
    const leaderId = props.unitData.leader_id || props.unitData.leader?.id || null
    selectedLeaderOption.value = props.unitData.leader ? formatUserOption(props.unitData.leader) : null
    form.value = {
      name: props.unitData.name || '',
      leader_id: leaderId,
    }
    if (selectedLeaderOption.value) {
      leaderOptions.value = [selectedLeaderOption.value]
    }
  } else {
    selectedLeaderOption.value = null
    leaderOptions.value = []
    form.value = {
      name: '',
      leader_id: null,
    }
  }

  fetchLeaders('')
})

const handleClose = () => {
  emit('handleClose', false)
}

const handleSubmit = async () => {
  const result = await refForm.value?.validate()
  if (!result?.valid) return

  const payload = {
    name: form.value.name?.trim(),
    leader_id: form.value.leader_id || null,
  }

  let success = false
  if (isEdit.value) {
    success = await store.dispatch('unit/UpdateUnit', {
      id: props.unitData.id,
      data: payload,
    })
  } else {
    success = await store.dispatch('unit/CreateUnit', payload)
  }

  if (success) {
    handleClose()
  }
}
</script>
