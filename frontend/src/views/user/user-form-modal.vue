<template>
  <VDialog
    :model-value="props.isOpen"
    max-width="720"
    persistent
    @update:model-value="val => { if (!val) handleClose() }"
  >
    <DialogCloseBtn @click="handleClose" />

    <VCard :loading="loading">
      <VCardText class="pt-6">
        <div class="text-center mb-6">
          <h4 class="text-h4 mb-1">
            {{ isEdit ? 'Edit Data Pegawai' : 'Tambah Pegawai Baru' }}
          </h4>
          <p class="text-body-2 text-medium-emphasis mb-0">
            {{ isEdit ? 'Perbarui informasi dan hak akses pengguna' : 'Lengkapi data pengguna baru Politeknik Negeri Batam' }}
          </p>
        </div>

        <VForm
          ref="refForm"
          validate-on="submit lazy"
          @submit.prevent="handleSubmit"
        >
          <VRow>
            <VCol
              cols="12"
              md="6"
            >
              <AppTextField
                v-model="form.nip"
                label="NIP / ID Pengguna*"
                placeholder="Contoh: 198001012005"
                :disabled="isEdit"
                :rules="isEdit ? [] : [requiredValidator]"
              />
            </VCol>

            <VCol
              cols="12"
              md="6"
            >
              <AppTextField
                v-model="form.nama"
                label="Nama Lengkap*"
                placeholder="Nama tanpa gelar..."
                :rules="[requiredValidator]"
              />
            </VCol>

            <VCol
              cols="12"
              md="4"
            >
              <AppTextField
                v-model="form.gelar_dpn"
                label="Gelar Depan"
                placeholder="Contoh: Dr., Ir."
              />
            </VCol>

            <VCol
              cols="12"
              md="4"
            >
              <AppTextField
                v-model="form.gelar_blk"
                label="Gelar Belakang"
                placeholder="Contoh: S.T., M.Kom."
              />
            </VCol>

            <VCol
              cols="12"
              md="4"
            >
              <AppTextField
                v-model="form.email"
                label="Email"
                placeholder="nama@polibatam.ac.id"
                :rules="[emailValidator]"
              />
            </VCol>

            <VCol
              cols="12"
              md="6"
            >
              <AppCombobox
                v-model="form.unit"
                label="Unit Kerja"
                placeholder="Pilih atau ketik unit kerja"
                :items="unitNames"
                clearable
              />
            </VCol>

            <VCol
              cols="12"
              md="6"
            >
              <AppTextField
                v-model="form.staff"
                label="Jenis Staff / Jabatan"
                placeholder="Contoh: Tenaga Pendidik / Administrasi"
              />
            </VCol>

            <VCol
              cols="12"
              md="6"
            >
              <AppTextField
                v-model="form.status_karyawan"
                label="Status Karyawan"
                placeholder="Contoh: PNS / Pegawai Tetap / Dosen Tetap"
              />
            </VCol>

            <VCol
              cols="12"
              md="6"
            >
              <AppSelect
                v-model="form.role"
                label="Role Pengguna*"
                :items="USER_ROLE_OPTIONS"
                item-title="title"
                item-value="value"
                :rules="[requiredValidator]"
              />
            </VCol>

            <VCol cols="12">
              <VSwitch
                v-model="form.is_active"
                color="success"
                label="Status Akun Aktif"
                hide-details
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
              {{ isEdit ? 'Simpan Perubahan' : 'Tambah Pegawai' }}
            </VBtn>
          </div>
        </VForm>
      </VCardText>
    </VCard>
  </VDialog>
</template>

<script setup>
import axiosInstance from '@/utils/axios'
import { USER_ROLE, USER_ROLE_OPTIONS, getUserRole } from '@/utils/utils'

const props = defineProps({
  isOpen: {
    type: Boolean,
    required: true,
  },
  userData: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['handleClose'])

const store = useVuex()
const refForm = ref(null)
const unitNames = ref([])

const defaultForm = () => ({
  nip: '',
  nama: '',
  email: '',
  gelar_dpn: '',
  gelar_blk: '',
  unit: '',
  staff: '',
  status_karyawan: '',
  role: USER_ROLE.PEGAWAI,
  is_active: true,
})

const form = ref(defaultForm())

const isEdit = computed(() => Boolean(props.userData?.nip || props.userData?.id))
const loading = computed(() => store.state.user.loading.form)

const loadUnits = async () => {
  if (unitNames.value.length > 0) return
  try {
    const res = await axiosInstance({
      url: '/unit',
      method: 'GET',
      params: { page: 1, page_size: 200 },
    })
    const rows = res.data?.data || []
    unitNames.value = rows.map(u => u.name).filter(Boolean)
  } catch (error) {
    // Biarkan user tetap bisa mengetik unit secara manual jika gagal memuat daftar unit
  }
}

watch(() => props.isOpen, open => {
  if (!open) return

  loadUnits()
  refForm.value?.resetValidation()

  if (props.userData) {
    form.value = {
      nip: props.userData.nip || props.userData.id || '',
      nama: props.userData.nama || '',
      email: props.userData.email || '',
      gelar_dpn: props.userData.gelar_dpn || '',
      gelar_blk: props.userData.gelar_blk || '',
      unit: props.userData.unit || '',
      staff: props.userData.staff || '',
      status_karyawan: props.userData.status_karyawan || '',
      role: getUserRole(props.userData),
      is_active: props.userData.is_active !== false,
    }
  } else {
    form.value = defaultForm()
  }
})

const handleClose = () => {
  emit('handleClose', false)
}

const handleSubmit = async () => {
  const result = await refForm.value?.validate()
  if (!result?.valid) return

  const normalizeOptional = val => {
    const trimmed = val !== null && val !== undefined ? String(val).trim() : ''
    if (trimmed) return trimmed

    return isEdit.value ? '' : undefined
  }

  const payload = {
    nama: form.value.nama?.trim(),
    email: normalizeOptional(form.value.email),
    gelar_dpn: normalizeOptional(form.value.gelar_dpn),
    gelar_blk: normalizeOptional(form.value.gelar_blk),
    unit: normalizeOptional(form.value.unit),
    staff: normalizeOptional(form.value.staff),
    status_karyawan: normalizeOptional(form.value.status_karyawan),
    role: form.value.role,
    is_active: form.value.is_active,
  }

  let success = false
  if (isEdit.value) {
    success = await store.dispatch('user/UpdateUser', {
      id: props.userData.id || props.userData.nip,
      data: payload,
    })
  } else {
    success = await store.dispatch('user/CreateUser', {
      nip: form.value.nip?.trim(),
      ...payload,
    })
  }

  if (success) {
    handleClose()
  }
}
</script>
