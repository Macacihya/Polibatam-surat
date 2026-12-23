<template>
  <a
    v-if="props.documentId"
    href="#"
    class="d-flex flex-nowrap items-center"
    @click.prevent="handleOfficialDownload"
  >
    <VAvatar
      size="30"
      variant="tonal"
      color="primary"
      class="me-2"
    >
      <VIcon
        icon="tabler-file-type-pdf"
        size="18"
      />
    </VAvatar>
    <span class="text-body-1 font-weight-medium">
      {{ props.label }}
    </span>
  </a>

  <a
    v-else-if="resolvedUrl"
    href="#"
    class="d-flex flex-nowrap items-center"
    @click.prevent="openRepositoryFile(props.modelValue)"
  >
    <VAvatar
      size="30"
      variant="tonal"
      class="me-2"
    >
      <VIcon
        icon="tabler-cloud-download"
        size="18"
      />
    </VAvatar>
    <span class="text-body-1 font-weight-medium">
      {{ props.label }}
    </span>
  </a>

  <div v-else>
    Tidak Ada
  </div>
</template>

<script setup>
import { openRepositoryFile, resolveRepositoryUrl } from '@/utils/utils'

const props = defineProps({
  modelValue: String,
  documentId: {
    type: String,
    default: '',
  },
  label: {
    type: String,
    default: 'Download',
  },
})

const store = useVuex()
const resolvedUrl = computed(() => resolveRepositoryUrl(props.modelValue))

const handleOfficialDownload = () => {
  if (!props.documentId) return
  store.dispatch('document/DownloadOfficialPdf', {
    id: props.documentId,
  })
}
</script>
