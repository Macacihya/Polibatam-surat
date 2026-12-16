<template>
  <div>
    <VCard
      title="Daftar Persetujuan"
      :subtitle="`Surat yang menunggu verifikasi Anda · ${activeStageLabel}`"
    >
      <VCardText v-if="myStages.length >= 1">
        <VTabs
          v-model="activeStage"
          show-arrows
        >
          <VTab
            v-for="stage in myStages"
            :key="stage"
            :value="stage"
            @click="onChangeStage(stage)"
          >
            <VIcon
              start
              icon="tabler-list-check"
            />
            Tahap {{ stage }}: {{ getStageName(stage) }} ({{ meta[stage] ?? 0 }})
          </VTab>
        </VTabs>
      </VCardText>

      <VDivider />

      <VCardText>
        <div class="d-flex align-center justify-space-between flex-wrap gap-4">
          <div class="text-caption text-medium-emphasis d-flex align-center gap-1">
            <VIcon
              icon="tabler-info-circle"
              size="16"
            />
            <span>Arahkan kursor pada ikon detail (mata) di kolom Aksi untuk melihat ringkasan progres Tahap 1–3.</span>
          </div>
          <div style="inline-size: 20rem; max-inline-size: 100%;">
            <AppTextField
              v-model="table_options.search"
              density="compact"
              placeholder="Cari judul surat ..."
              append-inner-icon="tabler-search"
              clearable
            />
          </div>
        </div>

        <VDivider class="my-5" />

        <VDataTableServer
          v-model:options="table_options"
          v-model:items-per-page="table_options.page_size"
          v-model:page="table_options.page"
          :items-length="table_options.total_items"
          :headers="headers"
          :items="approvals"
          :loading="loading"
          :search="table_options.search"
          class="text-nowrap"
          @update:options="() => refetch()"
        >
          <template #item.title="{ item }">
            <div style="min-width: 24rem; text-wrap: pretty;">
              <RouterLink
                :to="`/submission/${item.id}`"
                class="font-weight-medium"
              >
                {{ item.title }}
              </RouterLink>
            </div>
          </template>

          <template #item.creator="{ item }">
            <CardUser :user="item.creator" />
          </template>

          <template #item.actions="{ item }">
            <div class="d-flex justify-end align-center gap-2">
              <DetailStageHoverBtn
                :item="item"
                :to="`/submission/${item.id}`"
              />

              <template v-if="item.needs_replacement">
                <VBtn
                  v-if="isAdmin(currentUser)"
                  size="small"
                  color="warning"
                  variant="flat"
                  prepend-icon="tabler-user-plus"
                  @click="openReplaceDialog(item)"
                >
                  Tunjuk Pengganti
                </VBtn>
                <VChip
                  v-else
                  size="x-small"
                  color="warning"
                  variant="tonal"
                >
                  Menunggu Pengganti
                </VChip>
              </template>
              <template v-else-if="canActOnItem(item)">
                <VBtn
                  size="small"
                  color="success"
                  variant="tonal"
                  @click="openDecision(item, 'approve')"
                >
                  <VIcon
                    start
                    icon="tabler-check"
                  />
                  Setujui
                </VBtn>

                <VBtn
                  size="small"
                  color="warning"
                  variant="tonal"
                  @click="openDecision(item, 'revision')"
                >
                  <VIcon
                    start
                    icon="tabler-edit"
                  />
                  Revisi
                </VBtn>

                <VBtn
                  size="small"
                  color="error"
                  variant="tonal"
                  @click="openDecision(item, 'reject')"
                >
                  <VIcon
                    start
                    icon="tabler-x"
                  />
                  Tolak
                </VBtn>
              </template>
              <VChip
                v-else
                size="x-small"
                color="secondary"
                variant="tonal"
              >
                Pengajuan Anda (Dialihkan)
              </VChip>
            </div>
          </template>

          <template #no-data>
            <div class="py-8 text-center text-medium-emphasis">
              <VIcon
                icon="tabler-circle-check"
                size="40"
                class="mb-2"
              />
              <div>Tidak ada surat yang menunggu persetujuan Anda.</div>
            </div>
          </template>
        </VDataTableServer>
      </VCardText>
    </VCard>

    <VerificationDecisionDialog
      v-model:isDialogVisible="isDecisionVisible"
      :mode="decisionMode"
      :submission="decisionTarget"
    />

    <ReplaceVerifierDialog
      v-model:isDialogVisible="isReplaceDialogVisible"
      :submission="replaceTarget"
      :default-stage="activeStage"
      @replaced="() => refetch(activeStage)"
    />
  </div>
</template>

<script setup>
import VerificationDecisionDialog from '@/views/verification/verification-decision-dialog.vue'
import ReplaceVerifierDialog from '@/views/verification/replace-verifier-dialog.vue'

const store = useVuex()
const router = useRouter()
const route = useRoute()

const currentUser = computed(() => store.state.app.user || getCurrentUser())
const myStages = computed(() => getVerifierStages(currentUser.value))
const initialStage = Number(route.query.stage)

const activeStage = ref(myStages.value.includes(initialStage) ? initialStage : (myStages.value[0] || 1))

const isDecisionVisible = ref(false)
const decisionMode = ref('approve')
const decisionTarget = ref(null)
const isReplaceDialogVisible = ref(false)
const replaceTarget = ref(null)

const openReplaceDialog = item => {
  replaceTarget.value = item
  isReplaceDialogVisible.value = true
}

const stagesFromStore = computed(() => store.state.verification.stages || [])

const getStageName = stageNo => {
  const found = stagesFromStore.value.find(s => Number(s.stage) === Number(stageNo))

  return found?.name || `Tahap ${stageNo}`
}

const activeStageLabel = computed(() => {
  if (!activeStage.value) return 'Semua Tahap'

  return `Tahap ${activeStage.value}: ${getStageName(activeStage.value)}`
})

const canActOnItem = item => {
  const me = currentUser.value
  if (!me || !item) return false
  if (item.needs_replacement) return false
  if (item.creator?.id === me.id || item.creator?.nip === me.nip) return false

  return true
}

const headers = [
  { sortable: false, title: 'Judul', key: 'title' },
  { sortable: false, title: 'Type', key: 'type' },
  { sortable: false, title: 'Diajukan Oleh', key: 'creator' },
  { sortable: false, title: 'Diajukan Pada', key: 'created_at', value: val => formatCalendar(val.created_at) },
  { sortable: false, title: 'Masuk Tahap Ini', key: 'stage_entered_at', value: val => formatCalendar(val.stage_entered_at) },
  { sortable: false, title: 'Aksi', key: 'actions', align: 'end' },
]

const loading = computed(() => store.state.verification.loading.approvals)
const approvals = computed(() => store.state.verification.approvals)
const meta = computed(() => store.state.verification.meta)

const table_options = computed({
  get: () => store.state.verification.approvals_options,
  set: value => store.commit('verification/SET_APPROVALS_OPTIONS', value),
})

const refetch = stageOverride => {
  const targetStage = (typeof stageOverride === 'number' || typeof stageOverride === 'string')
    ? Number(stageOverride)
    : activeStage.value

  return store.dispatch('verification/GetApprovals', { stage: targetStage })
}

const onChangeStage = stage => {
  activeStage.value = stage
  router.push({ query: { stage } })
  table_options.value = { page: 1 }
  refetch(stage)
}

const openDecision = (item, mode) => {
  decisionTarget.value = item
  decisionMode.value = mode
  isDecisionVisible.value = true
}

onBeforeMount(() => {
  table_options.value = { search: '', page: 1 }
})

watch(() => store.state.app.user, user => {
  if (!user) return
  if (!isVerifier(user)) return router.replace('/403')
  if (myStages.value.length > 0 && !myStages.value.includes(activeStage.value)) {
    activeStage.value = myStages.value[0]
    refetch(activeStage.value)
  }
})

onMounted(() => {
  // Menu ini hanya untuk akun yang terdaftar sebagai verifikator / pimpinan / admin
  if (!isVerifier(currentUser.value)) return router.replace('/403')
  store.dispatch('verification/GetStages')
})
</script>
