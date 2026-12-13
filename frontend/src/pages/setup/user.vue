<template>
  <div>
    <VCard
      title="Pegawai"
      subtitle="List pegawai Politeknik Negeri Batam"
    >
      <VDivider />

      <VCardText>
        <div class="d-flex align-center justify-end flex-wrap gap-3">
          <div style="inline-size: 20rem;">
            <AppTextField
              v-model="table_options.search"
              density="compact"
              placeholder="Search ..."
              append-inner-icon="tabler-search"
              clearable
              @update:model-value="onSearch"
            />
          </div>
          <div
            v-if="isAdmin()"
            class="d-flex align-center flex-wrap gap-3"
          >
            <VBtn
              color="primary"
              @click="openCreateModal"
            >
              <VIcon
                icon="tabler-plus"
                start
              />
              Tambah Pegawai
            </VBtn>
            <VBtn
              color="primary"
              variant="tonal"
              :loading="is_generate"
              @click="onGenerate"
            >
              <VIcon
                icon="tabler-refresh"
                start
              />
              Generate Pegawai
            </VBtn>
          </div>
        </div>
      </VCardText>

      <VDivider />

      <VCardText class="px-0 pt-0">
        <VDataTableServer
          v-model:options="table_options"
          v-model:items-per-page="table_options.page_size"
          v-model:page="table_options.page"
          :items-length="table_options.total_items"
          :headers="headers"
          :items="reports"
          :loading="loading"
          :search="table_options.search"
          @update:options="refetch"
        >
          <template #[`item.nama`]="{ item }">
            <div class="d-flex align-center gap-2 flex-wrap">
              <span>
                <span v-if="item.gelar_dpn">{{ item.gelar_dpn }} </span>{{ item.nama }}<span v-if="item.gelar_blk">, {{ item.gelar_blk }}</span>
              </span>
              <VChip
                v-if="item.is_active === false"
                color="secondary"
                size="x-small"
                variant="tonal"
              >
                Nonaktif
              </VChip>
            </div>
          </template>

          <template #[`item.role`]="{ item }">
            <VChip
              :color="getRoleMeta(item).color"
              size="small"
              variant="tonal"
            >
              <VIcon
                :icon="getRoleMeta(item).icon"
                size="14"
                start
              />
              {{ getRoleMeta(item).label }}
            </VChip>
          </template>

          <!-- Actions -->
          <template #item.actions="{ item }">
            <div class="d-flex justify-end align-center">
              <IconBtn @click="handleModalDetail(item.nip)">
                <VIcon icon="tabler-eye" />
              </IconBtn>

              <MoreBtn
                :menu-list="computedMoreList(item)"
                item-props
                color="undefined"
              />
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <DetailModal
      :is-open="modalDetail"
      @handle-close="handleModalDetail"
    />

    <UserFormModal
      :is-open="modalForm"
      :user-data="selectedUser"
      @handle-close="handleModalForm"
    />

    <!-- Dialog Ubah Role Pengguna (FR-04) -->
    <VDialog
      v-model="modalRole"
      max-width="480"
      persistent
    >
      <DialogCloseBtn @click="modalRole = false" />

      <VCard :loading="is_updating_role">
        <VCardTitle class="pt-5 px-6">
          Ubah Role Pengguna
        </VCardTitle>
        <VCardSubtitle class="px-6 pb-2">
          {{ roleTarget?.nama }} ({{ roleTarget?.nip }})
        </VCardSubtitle>

        <VDivider />

        <VCardText>
          <AppSelect
            v-model="selectedRole"
            label="Pilih Role*"
            :items="USER_ROLE_OPTIONS"
            item-title="title"
            item-value="value"
          />
          <p class="text-caption text-medium-emphasis mt-3 mb-0">
            Role <strong>Admin</strong> otomatis mendapatkan hak akses administrator penuh. Role <strong>Staff TU</strong> memiliki akses penerbitan dan pengelolaan dokumen resmi.
          </p>
        </VCardText>

        <VCardActions class="px-6 pb-5 justify-end gap-2">
          <VBtn
            variant="tonal"
            color="secondary"
            :disabled="is_updating_role"
            @click="modalRole = false"
          >
            Batal
          </VBtn>
          <VBtn
            color="primary"
            :loading="is_updating_role"
            @click="handleSaveRole"
          >
            Simpan Role
          </VBtn>
        </VCardActions>
      </VCard>
    </VDialog>
  </div>
</template>

<script setup>
import { USER_ROLE_OPTIONS, getCurrentUser, getRoleMeta, getUserRole, isAdmin } from '@/utils/utils'
import DetailModal from '@/views/user/user-detail-modal.vue'
import UserFormModal from '@/views/user/user-form-modal.vue'
import Swal from 'sweetalert2'

const store = useVuex()
const modalDetail = ref(false)
const modalForm = ref(false)
const selectedUser = ref(null)

const modalRole = ref(false)
const roleTarget = ref(null)
const selectedRole = ref('PEGAWAI')

const headers = ref([
  { sortable: false, title: "NIP", value: "nip" },
  { sortable: false, title: "Nama", value: "nama" },
  { sortable: false, title: "Staff", value: "staff" },
  { sortable: false, title: "Unit", value: "unit" },
  { sortable: false, title: "Role", value: "role" },
  { sortable: false, title: "Aksi", value: "actions", align: "end" },
])

const isSelf = item => {
  const me = getCurrentUser()
  if (!me) return false

  return item.id === me.id || item.nip === me.nip
}

const computedMoreList = computed(() => {
  return item => [
    {
      title: 'Pegawai Detail',
      prependIcon: 'tabler-eye',
      onClick: () => handleModalDetail(item.nip),
    },
    {
      title: 'Edit Pegawai',
      prependIcon: 'tabler-pencil',
      onClick: () => openEditModal(item),
      hidden: !isAdmin(),
    },
    {
      title: 'Ubah Role',
      prependIcon: 'tabler-user-shield',
      onClick: () => openRoleModal(item),
      hidden: !isAdmin(),
    },
    {
      title: 'Nonaktifkan / Hapus',
      prependIcon: 'tabler-trash',
      onClick: () => handleDeleteUser(item),
      hidden: !isAdmin() || isSelf(item),
    },
  ].filter(menuItem => !menuItem.hidden)
})

const handleModalDetail = value => {
  if (value) store.dispatch('user/GetReport', value)
  modalDetail.value = Boolean(value)
}

const openCreateModal = () => {
  selectedUser.value = null
  modalForm.value = true
}

const openEditModal = item => {
  selectedUser.value = { ...item }
  modalForm.value = true
}

const handleModalForm = value => {
  modalForm.value = Boolean(value)
  if (!value) selectedUser.value = null
}

const openRoleModal = item => {
  roleTarget.value = item
  selectedRole.value = getUserRole(item)
  modalRole.value = true
}

const handleSaveRole = async () => {
  if (!roleTarget.value?.nip) return

  const success = await store.dispatch('user/UpdateRole', {
    nip: roleTarget.value.nip,
    role: selectedRole.value,
  })

  if (success) {
    modalRole.value = false
    roleTarget.value = null
  }
}

const handleDeleteUser = item => {
  Swal.fire({
    title: 'Nonaktifkan / Hapus Pegawai?',
    text: `Apakah Anda yakin ingin menonaktifkan akun ${item.nama} (${item.nip})?`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Ya, Nonaktifkan',
    cancelButtonText: 'Batal',
  }).then(result => {
    if (result.isConfirmed) {
      store.dispatch('user/DeleteUser', item.id || item.nip)
    }
  })
}

const onGenerate = () => {
  store.dispatch('user/Generate')
}

const onSearch = () => {
  table_options.value = { page: 1 }
  refetch()
}

const loading = computed(() => store.state.user.loading.reports)
const is_generate = computed(() => store.state.user.loading.generate)
const is_updating_role = computed(() => store.state.user.loading.update_role)

const reports = computed(() => store.state.user.reports)

const table_options = computed({
  get: () => store.state.user.table_options,
  set: value => store.commit('user/SET_OPTIONS_TABLE', value),
})

const refetch = () => store.dispatch('user/GetReports')

onMounted(() => refetch())
</script>
