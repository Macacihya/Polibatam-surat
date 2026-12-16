<template>
  <div>
    <VCard
      title="Pengajuan Surat"
      subtitle="List Pengajuan Surat Politeknik Negeri Batam"
    >
      <VCardText>
        <VBtn to="/submission/form">
          <VIcon
            start
            icon="tabler-plus"
          />
          <span class="">
            Ajukan
          </span>
        </VBtn>
      </VCardText>

      <VDivider />

      <VCardText>
        <VTabs
          v-model="activeTab"
          show-arrows
        >
          <VTab
            v-for="(tab, index) in tabs"
            :key="`tab-${index}`"
            :color="tab.color"
            :value="tab.type"
            @click="() => onChangeTab(tab.type)"
          >
            <VIcon
              v-if="tab.icon"
              start
              :icon="tab.icon"
            />

            {{ tab.display }} ({{ tab.length || 0 }})
          </VTab>
        </VTabs>
      </VCardText>

      
      <VCardText>
        <div class="d-flex align-center justify-space-between flex-wrap gap-4">
          <div class="text-caption text-medium-emphasis">
            Menampilkan pengajuan yang Anda ajukan, verifikasi, atau ditandai ke akun/unit/grup Anda.
          </div>
          <div class="d-flex align-center flex-wrap gap-3">
            <div style="inline-size: 15rem;">
              <AppSelect
                v-model="selectedType"
                density="compact"
                placeholder="Semua Jenis Naskah"
                :items="typeFilterOptions"
                item-title="title"
                item-value="value"
                clearable
                @update:model-value="onTypeFilterChange"
              />
            </div>
            <div style="inline-size: 18rem;">
              <AppTextField
                v-model="table_options.search"
                density="compact"
                placeholder="Search ..."
                append-inner-icon="tabler-search"
                clearable
              />
            </div>
          </div>
        </div>
        <VDivider class="my-5" />
        <VDataTableServer 
          v-model:options="table_options"
          v-model:items-per-page="table_options.page_size"
          v-model:page="table_options.page"
          :items-length="table_options.total_items"
          :headers="headers"
          :items="reports"
          :loading="loading"
          :search="table_options.search"
          class="text-nowrap"
          @update:options="refetch"
        >
          <!-- Actions -->
          <template #item.title="{ item }">
            <div style="min-width: 24rem; text-wrap: pretty;">
              <RouterLink :to="`/submission/${item.id}`">
                {{ item.title }}
              </RouterLink>
            </div>
          </template>
          <template #item.user_role="{ item }">
            <VChip
              size="x-small"
              :color="getUserSubmissionRole(item).color"
              variant="tonal"
            >
              <VIcon
                :icon="getUserSubmissionRole(item).icon"
                size="13"
                start
              />
              {{ getUserSubmissionRole(item).label }}
            </VChip>
          </template>
          <template #item.status="{ item }">
            <ChipSubmissionStatus :status="item.status" />
          </template>
          <template #item.filepath_attachment="{ item }">
            <div
              v-if="item.attachments?.length"
              class="d-flex align-center gap-2"
            >
              <AppDownloadButton :model-value="item.attachments[0].filepath" />
              <VChip
                v-if="item.attachments.length > 1"
                size="x-small"
                color="info"
                variant="tonal"
              >
                +{{ item.attachments.length - 1 }} berkas
              </VChip>
            </div>
            <AppDownloadButton
              v-else
              v-model="item.filepath_attachment"
            />
          </template>
          <template #item.filepath="{ item }">
            <AppDownloadButton v-model="item.filepath" />
          </template>

          <template #item.creator="{ item }">
            <CardUser :user="item.creator" />
          </template>

          <template #item.actions="{ item }">
            <div class="d-flex justify-end align-center">
              <DetailStageHoverBtn
                :item="item"
                :to="`/submission/${item.id}`"
              />
              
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
  </div>

  <SubmissionFormRejectModal v-model:isDialogVisible="isDialogFormRejectVisible" />
</template>

<script setup>
import SubmissionFormRejectModal from '@/views/submission/submission-form-reject-modal.vue'
import { toast } from 'vue-sonner'

const router = useRouter()
const route = useRoute()

const activeTab = ref(route.query.tab || "ALL")
const selectedType = ref(route.query.type || "ALL")
const isDialogFormRejectVisible = ref(false)

const onChangeTab = tab => {
  activeTab.value = tab
  table_options.value = { page: 1 }
  router.push({ query: { ...route.query, tab } })
  refetch()
}

const onTypeFilterChange = val => {
  const nextType = val || 'ALL'
  selectedType.value = nextType
  table_options.value = { page: 1 }
  router.push({ query: { ...route.query, type: nextType === 'ALL' ? undefined : nextType } })
  refetch()
}

const typeFilterOptions = computed(() => {
  const active = (store.state.documentType?.activeItems || [])
    .map(item => ({ title: item.name, value: item.name }))

  const fallback = active.length > 0
    ? active
    : [
        { title: 'SK Honor', value: 'SK Honor' },
        { title: 'SK Non-Honor', value: 'SK Non-Honor' },
        { title: 'Perdir', value: 'Perdir' },
        { title: 'Surat Tugas', value: 'Surat Tugas' },
        { title: 'Surat Keputusan', value: 'Surat Keputusan' },
      ]

  return [
    { title: 'Semua Jenis Naskah', value: 'ALL' },
    ...fallback,
  ]
})

const tabs = computed(() => ([
  {
    icon: 'tabler-file-pencil',
    type: "DRAFT",
    display: 'Draf',
    color: 'secondary',
    length: report_meta.value.DRAFT,
  },
  {
    icon: 'tabler-clock',
    type: "POSTED",
    display: 'Diposting',
    color: 'warning',
    length: report_meta.value.POSTED,
  },
  {
    icon: 'tabler-edit',
    type: "REVISION",
    display: 'Perlu Revisi',
    color: 'warning',
    length: report_meta.value.REVISION,
  },
  {
    icon: 'tabler-check',
    type: "APPROVED",
    display: 'Disetujui',
    color: 'info',
    length: report_meta.value.APPROVED,
  },
  {
    icon: 'tabler-archive',
    type: "PUBLISHED",
    display: 'Diterbitkan',
    color: 'success',
    length: report_meta.value.PUBLISHED,
  },
  {
    icon: 'tabler-x',
    type: "REJECTED",
    display: 'Ditolak',
    color: 'error',
    length: report_meta.value.REJECTED,
  },
  {
    icon: 'tabler-list',
    type: "ALL",
    display: 'Semua',
    color: 'primary',
    length: report_meta.value.ALL,
  },
]))

const store = useVuex()

const headers = ref([
  { sortable: false, title: "Judul", key: "title" },
  { sortable: false, title: "Peran Anda", key: "user_role" },
  { sortable: false, title: "Type", key: "type" },
  { sortable: false, title: "Status", key: "status" },
  { sortable: false, title: "Diajukan Oleh", key: "creator" },
  { sortable: false, title: "Lampiran", key: "filepath_attachment" },
  { sortable: false, title: "Dokumen", key: "filepath" },
  { sortable: false, title: "Diajukan Pada", key: "created_at", value: val => formatCalendar(val.submitted_at || val.created_at) },
  { sortable: false, title: "Aksi", key: "actions", align: "end" },
])

const getUserSubmissionRole = item => {
  const user = getCurrentUser()
  const isOwner = user && (item.creator_id === user.id || item.creator?.nip === user.nip || item.creator?.id === user.id)
  if (isOwner) {
    return { label: 'Pengusul', color: 'primary', icon: 'tabler-edit' }
  }

  const isVer = user && Array.isArray(item.verifications) && item.verifications.some(
    v => v.verifier_id === user.id || v.verifier?.nip === user.nip,
  )
  if (isVer) {
    return { label: 'Verifikator', color: 'warning', icon: 'tabler-checklist' }
  }

  return { label: 'Ditandai', color: 'info', icon: 'tabler-tag' }
}

const canModify = item => {
  const user = getCurrentUser()
  const isOwner = user && (item.creator_id === user.id || item.creator?.nip === user.nip || item.creator?.id === user.id)

  return isAdmin() || isOwner
}

const computedMoreList = computed(() => {
  return item => [
    {
      title: 'Detail',
      prependIcon: 'tabler-eye',
      to: `/submission/${item.id}`,
    },
    {
      title: 'Edit',
      prependIcon: 'tabler-pencil',
      to: `/submission/form?submission_id=${item.id}`,
      hidden: !['DRAFT', 'REVISION'].includes(item.status) || !canModify(item),
    },
    {
      title: 'Posting Pengajuan',
      prependIcon: 'tabler-upload',
      onClick: () => handleUpdateStatus(item.id, 'POSTED'),
      hidden: item.status !== 'DRAFT' || !canModify(item),
    },
    // Tombol 'Setujui Pengajuan' legacy dinonaktifkan agar tidak mem-bypass alur verifikasi 3 tahap.
    // Pengguna diarahkan ke menu Verifikasi untuk memproses tahapan verifikasi secara berurutan.
    {
      title: 'Proses Verifikasi',
      prependIcon: 'tabler-file-check',
      to: '/verification',
      hidden: item.status !== 'POSTED' || !isVerifier() || (!isAdmin() && item.creator_id && item.creator_id === getCurrentUser()?.id),
    },
    {
      title: 'Terbitkan Dokumen',
      prependIcon: 'tabler-archive',
      to: `/submission/form-publish?submission_id=${item.id}`,
      hidden: item.status !== 'APPROVED' || !hasRole('ADMIN', 'STAFF_TU'),
    },
    {
      title: 'Tolak Pengajuan',
      prependIcon: 'tabler-x',
      onClick: () => handleReject(item.id),
      hidden: ['PUBLISHED', 'REJECTED'].includes(item.status) || !isAdmin(),
    },
    {
      title: 'Hapus Dokumen',
      prependIcon: 'tabler-trash',
      onClick: () => handleDelete(item.id),
      hidden: ['APPROVED', 'PUBLISHED'].includes(item.status) || !canModify(item),
    },
  ].filter(item => {
    if(item.hidden) return !item.hidden
    
    return true
  })
})

const handleDelete = async submission_id => {
  const confirm = await SwalDelete()
  if (confirm) store.dispatch("submission/Delete", submission_id)
}

const handleUpdateStatus = async (submission_id, status) => {
  if (status === 'APPROVED') {
    toast.error('Persetujuan surat harus melalui alur verifikasi 3 tahap di menu Verifikasi.')
    return
  }
  const confirm = await SwalUpdateStatus(status)
  if (confirm) {
    const ok = await store.dispatch("submission/UpdateStatus", { id: submission_id, status })
    if (ok) {
      onChangeTab(status)
    }
  }
}

const handleReject = async submission_id => {
  store.commit('submission/SET_IS_UPDATE', submission_id)
  isDialogFormRejectVisible.value = true
}

const loading = computed(() => store.state.submission.loading.reports)
const reports = computed(() => store.state.submission.reports)
const report_meta = computed(() => store.state.submission.meta)

const table_options = computed({
  get: () => store.state.submission.table_options,
  set: value => store.commit('submission/SET_OPTIONS_TABLE', value),
})

const refetch = () => store.dispatch('submission/GetReports', {
  status: activeTab.value === 'ALL' ? undefined : activeTab.value,
  type: selectedType.value && selectedType.value !== 'ALL' ? selectedType.value : undefined,
})

onMounted(() => {
  store.dispatch('documentType/FetchActiveDocumentTypes')
  refetch()
})
</script>
