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
            <span>Arahkan kursor pada judul surat (atau ketuk ikon info) untuk melihat ringkasan progres Tahap 1–3.</span>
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
          @update:options="refetch"
        >
          <template #item.title="{ item }">
            <div
              class="d-flex align-center gap-2"
              style="min-width: 24rem;"
            >
              <!-- Transparansi Progres Tahap 1-3 (Hover di judul & tap ikon info untuk layar sentuh) -->
              <VMenu
                open-on-hover
                :close-on-content-click="false"
                location="bottom start"
                max-width="460"
              >
                <template #activator="{ props: menuProps }">
                  <div
                    v-bind="menuProps"
                    class="d-flex align-center gap-2 flex-grow-1"
                    style="text-wrap: pretty;"
                  >
                    <RouterLink
                      :to="`/submission/${item.id}`"
                      class="font-weight-medium"
                    >
                      {{ item.title }}
                    </RouterLink>
                    <IconBtn
                      size="x-small"
                      color="info"
                      variant="text"
                      aria-label="Ringkasan progres verifikasi"
                      @click.stop
                    >
                      <VIcon
                        icon="tabler-info-circle"
                        size="16"
                      />
                    </IconBtn>
                  </div>
                </template>

                <VCard
                  elevation="8"
                  class="pa-4"
                >
                  <div class="text-subtitle-2 font-weight-bold mb-1 text-wrap">
                    {{ item.title }}
                  </div>
                  <div class="d-flex flex-wrap gap-2 text-caption text-medium-emphasis mb-3">
                    <span>Jenis: <strong>{{ item.type || '-' }}</strong></span>
                    <span>•</span>
                    <span>Lampiran: <strong>{{ item.attachments_count ?? 0 }}</strong></span>
                  </div>
                  <div
                    v-if="item.units?.length"
                    class="text-caption text-medium-emphasis mb-3 text-wrap"
                  >
                    Unit Terkait: <strong>{{ item.units.join(', ') }}</strong>
                  </div>

                  <VDivider class="mb-3" />

                  <div class="text-caption font-weight-bold text-uppercase text-medium-emphasis mb-2">
                    Progres Verifikasi Berantai
                  </div>

                  <div class="d-flex flex-column gap-2">
                    <div
                      v-for="v in (item.verifications || [])"
                      :key="v.stage"
                      class="pa-2 rounded border bg-var-theme-background"
                    >
                      <div class="d-flex align-center justify-space-between gap-2 mb-1">
                        <span class="text-caption font-weight-bold">
                          Tahap {{ v.stage }}: {{ v.stage_name || getStageName(v.stage) }}
                        </span>
                        <VChip
                          size="x-small"
                          :color="getStepMeta(v, item.current_stage).color"
                          variant="tonal"
                        >
                          {{ getStepMeta(v, item.current_stage).label }}
                        </VChip>
                      </div>

                      <div class="text-caption text-medium-emphasis text-wrap">
                        <template v-if="v.status !== 'PENDING' && v.acted_by">
                          Oleh: <strong>{{ v.acted_by.nama }}</strong>
                          <span v-if="v.acted_at"> · {{ formatCalendar(v.acted_at) }}</span>
                        </template>
                        <template v-else>
                          Verifikator:
                          {{ (v.candidate_verifiers || []).map(c => c.nama).join(', ') || v.verifier?.nama || 'Belum ditentukan' }}
                        </template>
                      </div>

                      <div
                        v-if="v.remarks"
                        class="text-caption mt-1 text-wrap"
                        :class="v.status === 'REJECTED' ? 'text-error' : v.status === 'REVISION' ? 'text-warning' : 'text-medium-emphasis'"
                      >
                        Catatan: {{ v.remarks }}
                      </div>
                    </div>
                  </div>
                </VCard>
              </VMenu>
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
  </div>
</template>

<script setup>
import VerificationDecisionDialog from '@/views/verification/verification-decision-dialog.vue'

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

const stagesFromStore = computed(() => store.state.verification.stages || [])

const getStageName = stageNo => {
  const found = stagesFromStore.value.find(s => Number(s.stage) === Number(stageNo))

  return found?.name || `Tahap ${stageNo}`
}

const activeStageLabel = computed(() => {
  if (!activeStage.value) return 'Semua Tahap'

  return `Tahap ${activeStage.value}: ${getStageName(activeStage.value)}`
})

const getStepMeta = (verificationItem, currentStage) => {
  switch (verificationItem?.status) {
    case 'APPROVED':
      return { color: 'success', label: 'Disetujui' }
    case 'REVISION':
      return { color: 'warning', label: 'Perlu Revisi' }
    case 'REJECTED':
      return { color: 'error', label: 'Ditolak' }
    default:
      if (Number(verificationItem?.stage) === Number(currentStage)) {
        return { color: 'warning', label: 'Sedang Diproses' }
      }

      return { color: 'secondary', label: 'Menunggu Giliran' }
  }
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

const refetch = (stageOverride = activeStage.value) => store.dispatch('verification/GetApprovals', { stage: stageOverride })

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
