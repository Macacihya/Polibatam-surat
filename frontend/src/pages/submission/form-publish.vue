<template>
  <VForm
    ref="ref_form"
    validate-on="submit lazy"
    @submit.prevent="handleSubmit"
  >
    <VCard
      :loading="loading"
      class="overflow-visible"
    >
      <div class="sticky-header bg-background border-b">
        <VCardText class="d-flex justify-space-between align-center flex-wrap gap-3">
          <div>
            <VCardTitle>
              Form Penerbitan Dokumen SK
            </VCardTitle>
            <VCardSubtitle>
              Penerbitan nomor dan pengesahan Surat Keputusan Politeknik Negeri Batam
            </VCardSubtitle>
          </div>
          <div class="d-flex flex-row-reverse gap-3 align-center">
            <VBtn
              type="submit"
              color="primary"
              :loading="loading"
            >
              <VIcon
                icon="tabler-check"
                start
              />
              Terbitkan SK
            </VBtn>
            <VBtn
              variant="tonal"
              @click="handleClose"
            >
              Batal
            </VBtn>
          </div>
        </VCardText>
      </div>

      <VCardText class="pt-6">
        <VRow>
          <VCol cols="12">
            <div
              v-if="existingFilepath"
              class="d-flex align-center justify-space-between pa-3 mb-2 bg-grey-50 rounded border"
            >
              <div class="d-flex align-center gap-2">
                <VIcon
                  icon="tabler-file-text"
                  color="success"
                  size="20"
                />
                <span class="text-subtitle-2 font-weight-medium">
                  Dokumen Draf Word Terlampir dari Pengajuan
                </span>
              </div>
              <VBtn
                size="small"
                variant="tonal"
                color="primary"
                :href="existingFilepath"
                target="_blank"
                prepend-icon="tabler-download"
              >
                Unduh Draf Dokumen
              </VBtn>
            </div>

            <VFileInput
              v-model="localFile"
              show-size
              chips
              label="Unggah Berkas Dokumen SK Sah / Ditandatangani"
              prepend-icon="tabler-file-upload"
              accept=".pdf,.docx,.doc"
              :placeholder="existingFilepath ? 'Biarkan kosong untuk menggunakan berkas draf yang sudah ada, atau pilih berkas baru untuk mengganti' : 'Pilih berkas dokumen SK'"
              :messages="existingFilepath ? 'Dokumen draf sudah ada. Anda dapat mengunggah versi PDF bertandatangan bila tersedia.' : 'Wajib mengunggah berkas SK'"
              :rules="existingFilepath ? [] : [requiredValidator]"
            />
          </VCol>

          <VCol
            cols="12"
            md="6"
          >
            <AppDateTimePicker
              v-model="localDate"
              label="Tanggal Surat Terbit*"
              :rules="[requiredValidator]"
            />
          </VCol>

          <VCol
            cols="12"
            md="6"
          >
            <AppTextField
              v-model="localCode"
              label="Nomor Surat Keputusan (SK)*"
              placeholder="Contoh: 001/K/PL29/11/2026"
              :rules="[requiredValidator]"
            />
          </VCol>
            
          <VCol
            cols="12"
          >
            <AppTextField
              v-model="localTitle"
              label="Nama / Judul Surat Keputusan*"
              placeholder="Judul lengkap SK..."
              :rules="[requiredValidator]"
            />
          </VCol>
        </VRow>
      </VCardText>

      <VCardText>
        <VExpansionPanels
          v-model="panel"
          multiple
        >
          <AppExpansionPanel
            :title="`Penerima Pegawai (${localUsers?.length || 0})`"
            class="px-0"
          >
            <TableSelectUser v-model="localUsers" />
          </AppExpansionPanel>
          
          <AppExpansionPanel
            :title="`Penerima Unit Kerja (${localUnits?.length || 0})`"
            class="px-0"
          >
            <TableSelectUnit v-model="localUnits" />
          </AppExpansionPanel> 
         
          <AppExpansionPanel
            :title="`Penerima Kelompok / Group (${localGroups?.length || 0})`"
            class="px-0"
          >
            <TableSelectGroup v-model="localGroups" />
          </AppExpansionPanel>
        </VExpansionPanels>
      </VCardText>
    </VCard>
  </VForm>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useVuex } from '@/utils/vuex'
import { toast } from 'vue-sonner'
import moment from 'moment'

const store = useVuex()
const router = useRouter()
const route = useRoute()
const ref_form = ref()
const panel = ref([0])
const submission_id = ref(route.query.submission_id)

const localFile = ref(null)
const existingFilepath = ref('')
const localTitle = ref('')
const localCode = ref('')
const localDate = ref(moment().format('YYYY-MM-DD'))
const localUsers = ref([])
const localUnits = ref([])
const localGroups = ref([])

const handleClose = () => router.push('/submission')

const loading = computed(() => store.state.submission.loading.form)

const handleSubmit = async () => {
  const { valid } = await ref_form.value.validate()
  if (!valid) {
    toast.error('Mohon lengkapi seluruh field bertanda bintang (*)')
    return
  }

  if (!submission_id.value) {
    toast.error('ID pengajuan tidak ditemukan')
    return
  }

  // Determine final filepath (uploaded file or existing filepath string)
  let finalFile = existingFilepath.value
  if (localFile.value) {
    finalFile = Array.isArray(localFile.value) ? localFile.value[0] : localFile.value
  }

  if (!finalFile) {
    toast.error('Berkas dokumen SK wajib dilampirkan')
    return
  }

  // Commit synchronized state to store form once
  store.commit('submission/SET_FORM', { key: 'title', value: localTitle.value })
  store.commit('submission/SET_FORM', { key: 'code', value: localCode.value })
  store.commit('submission/SET_FORM', { key: 'date', value: localDate.value })
  store.commit('submission/SET_FORM', { key: 'filepath', value: finalFile })
  store.commit('submission/SET_FORM', { key: 'users', value: localUsers.value })
  store.commit('submission/SET_FORM', { key: 'units', value: localUnits.value })
  store.commit('submission/SET_FORM', { key: 'groups', value: localGroups.value })

  try {
    const res = await store.dispatch('submission/Publish', submission_id.value)
    if (res) {
      handleClose()
    }
  } catch (err) {
    console.error('Publish error:', err)
  }
}

onMounted(async () => {
  if (!hasRole('ADMIN', 'STAFF_TU')) {
    return router.replace('/403')
  }

  if (submission_id.value) {
    try {
      const data = await store.dispatch('submission/SetFormUpdate', submission_id.value)
      if (data) {
        localTitle.value = data.title || ''
        localCode.value = store.state.submission.form.code || ''
        localDate.value = store.state.submission.form.date || moment().format('YYYY-MM-DD')
        existingFilepath.value = data.filepath || ''
        localUsers.value = data.users?.map(u => u.user_id) || []
        localUnits.value = data.units?.map(u => u.unit_name) || []
        localGroups.value = data.groups?.map(g => g.group_id) || []
      }
    } catch (e) {
      console.error('Error loading form update:', e)
    }
  } else {
    router.replace('/404')
  }
})
</script>

<style lang="scss" scoped>
.sticky-header {
  position: sticky;
  z-index: 9;
  inset-block-start: 64px;
  transition: all 0.3s ease-in-out;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
}
</style>
