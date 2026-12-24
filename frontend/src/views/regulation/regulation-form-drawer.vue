<template>
  <VNavigationDrawer
    temporary
    location="end"
    class="scrollable-content w-100"
    style="max-width: 680px;"
    :model-value="props.open"
    @update:model-value="handleClose"
    @click:outside="handleClose"
  >
    <AppDrawerHeaderSection @click="handleClose" />
  
    <PerfectScrollbar :options="{ wheelPropagation: false }">
      <VCard flat>
        <VCardText>
          <VForm
            validate-on="submit lazy"
            @submit.prevent="handleSubmit"
          >
            <VCardItem class="text-center">
              <VCardTitle class="text-h3 mb-3">
                {{ is_update ? 'Update' : 'Add' }} Regulation
              </VCardTitle>
              <p class="mb-0">
                Please fill in the form below to  {{ is_update ? 'update' : 'Add' }} a Regulation
              </p>
            </VCardItem>

            <VRow>
              <VCol cols="12">
                <AppTextarea
                  v-model="title"
                  :rules="[requiredValidator]"
                  label="Regulation"
                />
              </VCol>

              <VCol cols="12">
                <div
                  v-if="filepath && !remove_file"
                  class="d-flex align-center justify-space-between gap-2 pa-3 mb-3 rounded border bg-var-theme-background flex-wrap"
                >
                  <div class="d-flex align-center gap-2 text-body-2">
                    <VIcon
                      icon="tabler-file-type-pdf"
                      color="error"
                      size="20"
                    />
                    <span class="font-weight-medium">Berkas PDF Tersimpan</span>
                  </div>
                  <div class="d-flex align-center gap-2">
                    <VBtn
                      size="x-small"
                      variant="tonal"
                      color="primary"
                      prepend-icon="tabler-external-link"
                      @click="openRepositoryFile(filepath)"
                    >
                      Buka PDF
                    </VBtn>
                    <VBtn
                      size="x-small"
                      variant="tonal"
                      color="error"
                      prepend-icon="tabler-trash"
                      @click="removeStoredFile"
                    >
                      Hapus
                    </VBtn>
                  </div>
                </div>

                <VFileInput
                  v-model="file"
                  accept=".pdf,application/pdf"
                  show-size
                  chips
                  clearable
                  prepend-icon="tabler-file-type-pdf"
                  label="Unggah Berkas PDF Regulasi (Opsional)"
                  messages="Hanya berkas berformat PDF (.pdf)"
                  @update:model-value="onFileChange"
                />
              </VCol>
            </VRow>

            <br>
            <div class="d-flex flex-row-reverse gap-3">
              <VBtn
                type="submit"
                :loading="loading"
              >
                Submit
              </VBtn>
              <VBtn
                variant="tonal"
                @click="handleClose"
              >
                Cancel
              </VBtn>
            </div>
          </VForm>
        </VCardText>
      </VCard>
    </PerfectScrollbar>
  </VNavigationDrawer>
</template>

<script setup>
import { PerfectScrollbar } from 'vue3-perfect-scrollbar'
import { openRepositoryFile } from '@/utils/utils'

const props = defineProps({
  open: { type: Boolean, required: false },
})

const emit = defineEmits(['handleClose'])

const store = useVuex()

const handleClose = () => {
  store.commit('regulation/SET_IS_UPDATE', false)
  store.commit('regulation/RESET_FORM')

  emit('handleClose', false)
}

const handleSubmit = async e => {
  const { valid } = await e

  if(valid){
    if(is_update.value){
      store.dispatch('regulation/Update', is_update.value).then(res => {
        if(res) handleClose()
      })
    }else{
      store.dispatch('regulation/Create').then(res => {
        if(res) handleClose()
      })
    }
  }
}

const loading = computed(() => store.state.regulation.loading.form)
const is_update = computed(() => store.state.regulation.is_update)

const title = computed({
  get: () => store.state.regulation.form.title,
  set: value => store.commit('regulation/SET_FORM', {
    key: 'title',
    value,
  }),
})

const file = computed({
  get: () => store.state.regulation.form.file,
  set: value => store.commit('regulation/SET_FORM', {
    key: 'file',
    value,
  }),
})

const filepath = computed(() => store.state.regulation.form.filepath || '')

const remove_file = computed({
  get: () => Boolean(store.state.regulation.form.remove_file),
  set: value => store.commit('regulation/SET_FORM', {
    key: 'remove_file',
    value,
  }),
})

const removeStoredFile = () => {
  remove_file.value = true
  file.value = null
}

const onFileChange = val => {
  const hasNewFile = Array.isArray(val) ? val.length > 0 : Boolean(val)
  if (hasNewFile) {
    remove_file.value = false
  }
}
</script>
