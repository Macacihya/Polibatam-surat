<template>
  <a
    v-if="resolvedUrl"
    :href="resolvedUrl"
    target="_blank"
    rel="noopener noreferrer"
    class="d-flex flex-nowrap items-center"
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
      Download
    </span>
  </a>

  <div v-else>
    Tidak Ada
  </div>
</template>

<script setup>
import { resolveRepositoryUrl } from '@/utils/utils'

const props = defineProps({
  modelValue: String,
})

const resolvedUrl = computed(() => resolveRepositoryUrl(props.modelValue))
</script>
