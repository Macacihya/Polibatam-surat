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

const fetchLeaders = async (keyword = '') => {
  loadingLeaders.value = true
  try {
    const res = await axiosInstance({
      url: '/user',
      method: 'GET',
      params: {
        page: 1,
        page_size: 30,
        search: keyword || undefined,
      },
    })
    const rows = (res.data?.data || []).map(formatUserOption)

    // Pertahankan leader terpilih agar label tetap tampil walau tidak di halaman pencarian saat ini
    if (props.unitData?.leader && !rows.some(r => r.id === props.unitData.leader.id)) {
      rows.unshift(formatUserOption(props.unitData.leader))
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
  fetchLeaders(val)
}, { debounce: 350 })

watch(() => props.isOpen, open => {
  if (!open) return

  refForm.value?.resetValidation()
  leaderSearch.value = ''

  if (props.unitData) {
    form.value = {
      name: props.unitData.name || '',
      leader_id: props.unitData.leader_id || props.unitData.leader?.id || null,
    }
  } else {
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
