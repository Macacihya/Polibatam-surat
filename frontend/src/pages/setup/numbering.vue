<template>
  <div>
    <VCard
      title="Pengaturan Pola Penomoran Surat"
      subtitle="Atur format penomoran otomatis per jenis naskah dinas serta reset counter nomor urut"
      class="mb-6"
    >
      <VDivider />

      <VCardText>
        <VAlert
          variant="tonal"
          color="info"
          icon="tabler-hash"
          class="mb-4"
        >
          <div class="font-weight-semibold mb-1">
            Variabel Placeholder yang Didukung:
          </div>
          <div class="d-flex flex-wrap gap-2 text-caption">
            <code>{no}</code> (001)
            <span>·</span>
            <code>{no_raw}</code> (1)
            <span>·</span>
            <code>{type}</code> (Kode Jenis)
            <span>·</span>
            <code>{unit}</code> (Unit Pengusul)
            <span>·</span>
            <code>{month}</code> (01–12)
            <span>·</span>
            <code>{month_roman}</code> (I–XII)
            <span>·</span>
            <code>{year}</code> (2026)
          </div>
        </VAlert>

        <div class="d-flex align-center justify-space-between flex-wrap gap-4">
          <div style="inline-size: 20rem; max-inline-size: 100%;">
            <AppTextField
              v-model="search"
              density="compact"
              placeholder="Cari jenis atau pola..."
              prepend-inner-icon="tabler-search"
              clearable
            />
          </div>

          <VBtn
            v-if="isAdmin()"
            color="primary"
            prepend-icon="tabler-plus"
            @click="openCreateDialog"
          >
            Tambah Pola Penomoran
          </VBtn>
        </div>
      </VCardText>

      <VDivider />

      <VCardText class="px-0 pt-0">
        <VDataTable
          :headers="headers"
          :items="filteredPatterns"
          :loading="loading"
          class="text-no-wrap"
        >
          <template #item.type="{ item }">
            <VChip
              color="primary"
              variant="tonal"
              size="small"
              class="font-weight-medium"
            >
              {{ item.type }}
            </VChip>
          </template>

          <template #item.pattern="{ item }">
            <code class="text-body-2">{{ item.pattern }}</code>
          </template>

          <template #item.last_number="{ item }">
            <div class="d-flex align-center gap-2">
              <VChip
                size="small"
                color="info"
                variant="outlined"
              >
                #{{ item.last_number }}
              </VChip>
              <span class="text-caption text-medium-emphasis">({{ item.year }})</span>
            </div>
          </template>

          <template #item.reset_yearly="{ item }">
            <VChip
              size="x-small"
              :color="item.reset_yearly ? 'success' : 'secondary'"
              variant="tonal"
            >
              {{ item.reset_yearly ? 'Ya (Tahunan)' : 'Tidak' }}
            </VChip>
          </template>

          <template #item.is_active="{ item }">
            <VSwitch
              :model-value="item.is_active"
              :disabled="!isAdmin() || actionLoading"
              color="success"
              density="compact"
              hide-details
              @update:model-value="val => onToggleActive(item, val)"
            />
          </template>

          <template #item.actions="{ item }">
            <div
              v-if="isAdmin()"
              class="d-flex justify-end align-center gap-1"
            >
              <IconBtn
                size="small"
                color="warning"
                @click="handleResetCounter(item)"
              >
                <VIcon icon="tabler-rotate-clockwise" />
                <VTooltip
                  activator="parent"
                  location="top"
                >
                  Reset Counter ke 0
                </VTooltip>
              </IconBtn>

              <IconBtn
                size="small"
                color="primary"
                @click="openEditDialog(item)"
              >
                <VIcon icon="tabler-pencil" />
                <VTooltip
                  activator="parent"
                  location="top"
                >
                  Edit Pola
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
                  Hapus Pola
                </VTooltip>
              </IconBtn>
            </div>
          </template>

          <template #no-data>
            <div class="text-center py-6 text-disabled">
              Belum ada pola penomoran surat.
            </div>
          </template>
        </VDataTable>
      </VCardText>
    </VCard>

    <!-- DIALOG TAMBAH / EDIT POLA -->
    <VDialog
      v-model="dialog"
      max-width="580"
      persistent
    >
      <DialogCloseBtn @click="dialog = false" />

      <VCard :loading="actionLoading">
        <VCardTitle class="pt-5 px-6">
          {{ isEdit ? 'Edit Pola Penomoran Surat' : 'Tambah Pola Penomoran Baru' }}
        </VCardTitle>

        <VDivider />

        <VCardText>
          <VForm
            ref="refForm"
            validate-on="submit lazy"
            @submit.prevent="handleSave"
          >
            <VRow>
              <VCol cols="12">
                <AppCombobox
                  v-model="form.type"
                  label="Jenis Naskah Dinas*"
                  placeholder="Pilih atau ketik jenis surat (misal: Surat Tugas)"
                  :items="typeSuggestions"
                  :rules="[requiredValidator]"
                />
              </VCol>

              <VCol cols="12">
                <AppTextField
                  v-model="form.pattern"
                  label="Format Pola Penomoran*"
                  placeholder="{no}/PL29/SK/{month_roman}/{year}"
                  :rules="[requiredValidator]"
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model.number="form.last_number"
                  type="number"
                  min="0"
                  label="Counter Terakhir"
                  hint="Nomor berikutnya = Counter Terakhir + 1"
                  persistent-hint
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <AppTextField
                  v-model.number="form.year"
                  type="number"
                  label="Tahun Counter"
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <VSwitch
                  v-model="form.reset_yearly"
                  color="primary"
                  label="Reset Counter Tiap Tahun"
                  hide-details
                />
              </VCol>

              <VCol
                cols="12"
                md="6"
              >
                <VSwitch
                  v-model="form.is_active"
                  color="success"
                  label="Status Aktif"
                  hide-details
                />
              </VCol>

              <VCol cols="12">
                <VAlert
                  variant="tonal"
                  color="primary"
                  density="compact"
                >
                  <div class="text-caption">
                    Pratinjau Nomor Berikutnya:
                  </div>
                  <div class="text-subtitle-2 font-weight-bold">
                    {{ livePreviewNumber }}
                  </div>
                </VAlert>
              </VCol>
            </VRow>

            <div class="d-flex justify-end gap-2 mt-6">
              <VBtn
                variant="tonal"
                color="secondary"
                :disabled="actionLoading"
                @click="dialog = false"
              >
                Batal
              </VBtn>
              <VBtn
                type="submit"
                color="primary"
                :loading="actionLoading"
              >
                {{ isEdit ? 'Simpan Perubahan' : 'Tambah Pola' }}
              </VBtn>
            </div>
          </VForm>
        </VCardText>
      </VCard>
    </VDialog>
  </div>
</template>

<script setup>
import { isAdmin } from '@/utils/utils'
import Swal from 'sweetalert2'

definePage({
  meta: {
    roles: ['ADMIN'],
  },
})

const store = useVuex()
const router = useRouter()
const search = ref('')
const dialog = ref(false)
const isEdit = ref(false)
const editId = ref(null)
const refForm = ref(null)

const currentYear = new Date().getFullYear()
const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

const form = ref({
  type: '',
  pattern: '{no}/PL29/SK/{month_roman}/{year}',
  last_number: 0,
  year: currentYear,
  reset_yearly: true,
  is_active: true,
})

const headers = [
  { title: 'Jenis Surat', key: 'type', sortable: true },
  { title: 'Format Pola', key: 'pattern', sortable: false },
  { title: 'Counter Terakhir', key: 'last_number', sortable: true },
  { title: 'Reset Tahunan', key: 'reset_yearly', sortable: false },
  { title: 'Aktif', key: 'is_active', sortable: true },
  { title: 'Aksi', key: 'actions', sortable: false, align: 'end' },
]

const patterns = computed(() => store.state.numbering?.patterns || [])
const loading = computed(() => store.state.numbering?.loading?.patterns || false)
const actionLoading = computed(() => store.state.numbering?.loading?.action || false)

const filteredPatterns = computed(() => {
  const q = (search.value || '').trim().toLowerCase()
  if (!q) return patterns.value

  return patterns.value.filter(
    p => p.type?.toLowerCase().includes(q) || p.pattern?.toLowerCase().includes(q),
  )
})

const typeSuggestions = computed(() => {
  const active = (store.state.documentType?.activeItems || []).map(d => d.name).filter(Boolean)

  return Array.from(new Set([...active, 'SURAT_KEPUTUSAN', 'Surat Tugas', 'SK Honor', 'SK Non-Honor', 'Perdir']))
})

const livePreviewNumber = computed(() => {
  const seq = Number(form.value.last_number || 0) + 1
  const now = new Date()
  const monthIdx = now.getMonth()
  const typeCode = String(form.value.type || 'SK')
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/[^A-Z0-9_-]/g, '')

  return String(form.value.pattern || '')
    .replace(/\{no\}/g, String(seq).padStart(3, '0'))
    .replace(/\{no_raw\}/g, String(seq))
    .replace(/\{type\}/g, typeCode || 'SK')
    .replace(/\{unit\}/g, 'UMUM')
    .replace(/\{month\}/g, String(monthIdx + 1).padStart(2, '0'))
    .replace(/\{month_roman\}/g, ROMAN_MONTHS[monthIdx] || 'I')
    .replace(/\{year\}/g, String(form.value.year || now.getFullYear()))
})

const openCreateDialog = () => {
  isEdit.value = false
  editId.value = null
  form.value = {
    type: '',
    pattern: '{no}/PL29/SK/{month_roman}/{year}',
    last_number: 0,
    year: currentYear,
    reset_yearly: true,
    is_active: true,
  }
  dialog.value = true
}

const openEditDialog = item => {
  isEdit.value = true
  editId.value = item.id
  form.value = {
    type: item.type || '',
    pattern: item.pattern || '',
    last_number: Number(item.last_number || 0),
    year: Number(item.year || currentYear),
    reset_yearly: item.reset_yearly !== false,
    is_active: item.is_active !== false,
  }
  dialog.value = true
}

const handleSave = async () => {
  const validResult = await refForm.value?.validate()
  if (!validResult?.valid) return

  const payload = {
    type: String(form.value.type || '').trim(),
    pattern: String(form.value.pattern || '').trim(),
    last_number: Number(form.value.last_number || 0),
    year: Number(form.value.year || currentYear),
    reset_yearly: Boolean(form.value.reset_yearly),
    is_active: Boolean(form.value.is_active),
  }

  let success = false
  if (isEdit.value) {
    success = await store.dispatch('numbering/UpdatePattern', {
      id: editId.value,
      data: payload,
    })
  } else {
    success = await store.dispatch('numbering/CreatePattern', payload)
  }

  if (success) dialog.value = false
}

const onToggleActive = (item, is_active) => {
  store.dispatch('numbering/UpdatePattern', {
    id: item.id,
    data: { is_active },
  })
}

const handleResetCounter = async item => {
  const res = await Swal.fire({
    title: 'Reset Counter Penomoran?',
    text: `Counter untuk "${item.type}" (saat ini #${item.last_number}) akan dikembalikan ke 0 untuk tahun ${currentYear}.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Ya, Reset ke 0',
    cancelButtonText: 'Batal',
  })

  if (res.isConfirmed) {
    await store.dispatch('numbering/UpdatePattern', {
      id: item.id,
      data: { last_number: 0, year: currentYear },
    })
  }
}

const handleDelete = async item => {
  const res = await Swal.fire({
    title: 'Hapus Pola Penomoran?',
    text: `Pola penomoran untuk "${item.type}" akan dihapus.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Ya, Hapus',
    cancelButtonText: 'Batal',
  })

  if (res.isConfirmed) {
    await store.dispatch('numbering/DeletePattern', item.id)
  }
}

onMounted(() => {
  if (!hasRole('ADMIN', 'STAFF_TU')) return router.replace('/403')
  store.dispatch('documentType/FetchActiveDocumentTypes')
  store.dispatch('numbering/GetPatterns')
})
</script>
