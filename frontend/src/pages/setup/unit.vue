<template>
  <div>
    <VCard
      title="Units"
      subtitle="List Units Politeknik Negeri Batam"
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
              Tambah Unit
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
              Generate Unit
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
          <template #[`item.leader`]="{ item }">
            <div v-if="item.leader">
              <div class="font-weight-medium">
                {{ [item.leader.gelar_dpn, item.leader.nama, item.leader.gelar_blk].filter(Boolean).join(' ') }}
              </div>
              <div class="text-caption text-medium-emphasis">
                NIP: {{ item.leader.nip }}
              </div>
            </div>
            <span
              v-else
              class="text-caption text-disabled"
            >
              Belum ditentukan
            </span>
          </template>

          <template #item.actions="{ item }">
            <div
              v-if="isAdmin()"
              class="d-flex justify-end align-center gap-1"
            >
              <IconBtn
                size="small"
                color="primary"
                @click="openEditModal(item)"
              >
                <VIcon icon="tabler-pencil" />
                <VTooltip
                  activator="parent"
                  location="top"
                >
                  Edit Unit
                </VTooltip>
              </IconBtn>

              <IconBtn
                size="small"
                color="error"
                @click="handleDelete(item)"
              >
                <VIcon icon="tabler-trash" />
                <VTooltip
                  activator="parent"
                  location="top"
                >
                  Hapus Unit
                </VTooltip>
              </IconBtn>
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <UnitFormModal
      :is-open="modalForm"
      :unit-data="selectedUnit"
      @handle-close="handleModalForm"
    />
  </div>
</template>

<script setup>
import { isAdmin } from '@/utils/utils'
import UnitFormModal from '@/views/unit/unit-form-modal.vue'
import Swal from 'sweetalert2'

const store = useVuex()
const modalForm = ref(false)
const selectedUnit = ref(null)

const headers = computed(() => [
  { sortable: false, title: "Nama Unit", value: "name" },
  { sortable: false, title: "Kepala Unit", value: "leader" },
  ...(isAdmin() ? [{ sortable: false, title: "Aksi", value: "actions", align: "end" }] : []),
])

const openCreateModal = () => {
  selectedUnit.value = null
  modalForm.value = true
}

const openEditModal = item => {
  selectedUnit.value = { ...item }
  modalForm.value = true
}

const handleModalForm = value => {
  modalForm.value = Boolean(value)
  if (!value) selectedUnit.value = null
}

const handleDelete = item => {
  Swal.fire({
    title: 'Hapus Unit Kerja?',
    text: `Apakah Anda yakin ingin menghapus unit "${item.name}"?`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Ya, Hapus',
    cancelButtonText: 'Batal',
  }).then(result => {
    if (result.isConfirmed) {
      store.dispatch('unit/DeleteUnit', item.id)
    }
  })
}

const onGenerate = () => {
  store.dispatch('unit/Generate')
}

const onSearch = () => {
  if (table_options.value.page !== 1) {
    table_options.value = { page: 1 }
  }
}

const loading = computed(() => store.state.unit.loading.reports)
const is_generate = computed(() => store.state.unit.loading.generate)

const reports = computed(() => store.state.unit.reports)

const table_options = computed({
  get: () => store.state.unit.table_options,
  set: value => store.commit('unit/SET_OPTIONS_TABLE', value),
})

const refetch = () => store.dispatch('unit/GetReports')

onMounted(() => refetch())
</script>
