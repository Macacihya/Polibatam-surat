<template>
  <div>
    <VRow>
      <!-- KARTU IDENTITAS PENGGUNA -->
      <VCol
        cols="12"
        md="4"
      >
        <VCard :loading="loadingProfile">
          <VCardText class="text-center pt-8 pb-6">
            <VAvatar
              size="88"
              color="primary"
              variant="tonal"
              class="mb-4"
            >
              <VImg :src="profile?.photo || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.nama || 'User')}&size=128`" />
            </VAvatar>

            <h5 class="text-h5 font-weight-semibold mb-1">
              {{ fullName || '-' }}
            </h5>
            <p class="text-body-2 text-medium-emphasis mb-3">
              NIP: {{ profile?.nip || '-' }}
            </p>

            <VChip
              :color="roleMeta.color"
              variant="tonal"
              size="small"
            >
              <VIcon
                :icon="roleMeta.icon"
                size="14"
                start
              />
              {{ roleMeta.label }}
            </VChip>
          </VCardText>

          <VDivider />

          <VCardText>
            <div class="text-overline text-medium-emphasis mb-3">
              Informasi Kepegawaian
            </div>

            <div class="d-flex flex-column gap-3 text-body-2">
              <div class="d-flex justify-space-between gap-2">
                <span class="text-medium-emphasis">Unit Kerja</span>
                <span class="font-weight-medium text-end">{{ profile?.unit || '-' }}</span>
              </div>
              <div class="d-flex justify-space-between gap-2">
                <span class="text-medium-emphasis">Jabatan / Staff</span>
                <span class="font-weight-medium text-end">{{ profile?.staff || '-' }}</span>
              </div>
              <div class="d-flex justify-space-between gap-2">
                <span class="text-medium-emphasis">Status Karyawan</span>
                <span class="font-weight-medium text-end">{{ profile?.status_karyawan || '-' }}</span>
              </div>
              <div class="d-flex justify-space-between gap-2">
                <span class="text-medium-emphasis">Status TTE</span>
                <VChip
                  :color="profile?.tte_link ? 'success' : 'warning'"
                  size="x-small"
                  variant="tonal"
                >
                  {{ profile?.tte_link ? 'Tersedia' : 'Belum Diatur' }}
                </VChip>
              </div>
              <div
                v-if="profile?.verifier_stages?.length"
                class="d-flex justify-space-between gap-2 align-center"
              >
                <span class="text-medium-emphasis">Tahap Verifikasi</span>
                <div class="d-flex gap-1 flex-wrap justify-end">
                  <VChip
                    v-for="stage in profile.verifier_stages"
                    :key="stage"
                    size="x-small"
                    color="info"
                    variant="outlined"
                  >
                    Tahap {{ stage }}
                  </VChip>
                </div>
              </div>
            </div>
          </VCardText>
        </VCard>
      </VCol>

      <!-- FORM PROFIL & LINK TTE -->
      <VCol
        cols="12"
        md="8"
      >
        <VCard
          title="Profil Saya & Link Tanda Tangan Elektronik (TTE)"
          subtitle="Kelola informasi kontak dan tautan/berkas TTE pribadi yang digunakan saat penandatanganan atau penerbitan dokumen resmi"
          :loading="loadingProfile || saving"
        >
          <VDivider />

          <VCardText>
            <VAlert
              variant="tonal"
              :color="profile?.tte_link ? 'success' : 'info'"
              :icon="profile?.tte_link ? 'tabler-signature' : 'tabler-info-circle'"
              class="mb-6"
            >
              <template v-if="profile?.tte_link">
                <div class="font-weight-medium mb-1">
                  Link TTE aktif sudah tersimpan pada akun Anda.
                </div>
                <div class="d-flex align-center gap-2 flex-wrap text-body-2">
                  <a
                    href="#"
                    class="text-primary font-weight-medium text-decoration-underline"
                    @click.prevent="openRepositoryFile(profile.tte_link)"
                  >
                    {{ profile.tte_link }}
                  </a>
                </div>
              </template>
              <template v-else>
                Anda belum mengatur <strong>Link TTE</strong>. Masukkan URL TTE resmi (misal tautan verifikasi/sertifikat TTE) atau unggah berkas/gambar tanda tangan elektronik Anda di bawah ini.
              </template>
            </VAlert>

            <VForm
              ref="refForm"
              validate-on="submit lazy"
              @submit.prevent="handleSubmit"
            >
              <VRow>
                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="form.email"
                    label="Email"
                    placeholder="nama@polibatam.ac.id"
                    :rules="[emailValidator]"
                  />
                </VCol>

                <VCol
                  cols="12"
                  md="6"
                >
                  <AppTextField
                    v-model="form.line_number"
                    label="No. Telepon / Ext / Line"
                    placeholder="Contoh: 0812xxxx / Ext. 123"
                  />
                </VCol>

                <VCol cols="12">
                  <VDivider class="my-2" />
                  <div class="text-subtitle-1 font-weight-semibold mt-4 mb-2">
                    Pengaturan Link / Berkas TTE (FR-27)
                  </div>

                  <VRadioGroup
                    v-model="tteInputMode"
                    inline
                    class="mb-3"
                  >
                    <VRadio
                      label="Input Link URL TTE"
                      value="url"
                    />
                    <VRadio
                      label="Unggah Berkas / Gambar TTE"
                      value="file"
                    />
                  </VRadioGroup>
                </VCol>

                <VCol
                  v-if="tteInputMode === 'url'"
                  cols="12"
                >
                  <AppTextField
                    v-model="form.tte_link"
                    label="Link TTE (URL atau Path)"
                    placeholder="https://tte.polibatam.ac.id/verify/..."
                    prepend-inner-icon="tabler-link"
                    clearable
                    hint="Masukkan URL http:// atau https:// TTE Anda. Kosongkan jika ingin menghapus link TTE."
                    persistent-hint
                    :rules="[tteUrlValidator]"
                  />
                </VCol>

                <VCol
                  v-else
                  cols="12"
                >
                  <VFileInput
                    v-model="tteFile"
                    label="Unggah Gambar / Berkas TTE*"
                    accept=".png,.jpg,.jpeg,.webp,.pdf"
                    prepend-icon=""
                    prepend-inner-icon="tabler-upload"
                    show-size
                    chips
                    hint="Format didukung: PNG, JPG, WEBP, atau PDF (maks. 50MB)"
                    persistent-hint
                    :rules="[requiredValidator]"
                  />
                </VCol>

                <!-- Pratinjau Gambar TTE jika file gambar -->
                <VCol
                  v-if="isTteImage && ttePreviewUrl"
                  cols="12"
                >
                  <div class="border rounded pa-3 bg-var-theme-background d-inline-block">
                    <div class="text-caption text-medium-emphasis mb-2">
                      Pratinjau Berkas TTE Saat Ini:
                    </div>
                    <img
                      :src="ttePreviewUrl"
                      alt="Pratinjau TTE"
                      style="max-height: 120px; max-width: 100%; object-fit: contain;"
                    >
                  </div>
                </VCol>
              </VRow>

              <div class="d-flex justify-end gap-3 mt-6">
                <VBtn
                  variant="tonal"
                  color="secondary"
                  :disabled="saving"
                  @click="resetForm"
                >
                  Reset
                </VBtn>
                <VBtn
                  type="submit"
                  color="primary"
                  :loading="saving"
                  prepend-icon="tabler-device-floppy"
                >
                  Simpan Profil & TTE
                </VBtn>
              </div>
            </VForm>
          </VCardText>
        </VCard>
      </VCol>
    </VRow>
  </div>
</template>

<script setup>
import { fetchRepositoryBlobUrl, getRoleMeta, openRepositoryFile } from '@/utils/utils'
import { toast } from 'vue-sonner'

const store = useVuex()
const refForm = ref(null)
const tteInputMode = ref('url')
const tteFile = ref(null)

const form = ref({
  email: '',
  line_number: '',
  tte_link: '',
})

const profile = computed(() => store.state.user.profile)
const loadingProfile = computed(() => store.state.user.loading.profile)
const saving = computed(() => store.state.user.loading.update_profile)

const fullName = computed(() => {
  const p = profile.value
  if (!p) return ''

  return [p.gelar_dpn, p.nama, p.gelar_blk].filter(Boolean).join(' ')
})

const roleMeta = computed(() => getRoleMeta(profile.value))

const ttePreviewUrl = ref('')

const isTteImage = computed(() => {
  const raw = profile.value?.tte_link || ''

  return /\.(png|jpe?g|webp|gif)$/i.test(raw)
})

const revokeTtePreview = () => {
  if (ttePreviewUrl.value && ttePreviewUrl.value.startsWith('blob:')) {
    URL.revokeObjectURL(ttePreviewUrl.value)
  }
  ttePreviewUrl.value = ''
}

watch(
  () => profile.value?.tte_link,
  async link => {
    revokeTtePreview()
    if (!link || !/\.(png|jpe?g|webp|gif)$/i.test(link)) return
    try {
      ttePreviewUrl.value = await fetchRepositoryBlobUrl(link)
    } catch {
      ttePreviewUrl.value = ''
    }
  },
  { immediate: true },
)

onBeforeUnmount(revokeTtePreview)

const tteUrlValidator = value => {
  if (!value || !String(value).trim()) return true
  const trimmed = String(value).trim()
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      // eslint-disable-next-line no-new
      new URL(trimmed)

      return true
    } catch {
      return 'Format URL TTE tidak valid (contoh: https://...)'
    }
  }

  return true
}

const syncFormFromProfile = data => {
  if (!data) return
  form.value = {
    email: data.email || '',
    line_number: data.line_number || '',
    tte_link: data.tte_link || '',
  }
  tteFile.value = null
}

const resetForm = () => {
  form.value = {
    email: profile.value?.email || '',
    line_number: profile.value?.line_number || '',
    tte_link: '',
  }
  tteFile.value = null
  tteInputMode.value = 'url'
  refForm.value?.resetValidation()
  toast.info('Input link/berkas TTE dikosongkan. Klik "Simpan Profil & TTE" untuk menghapus dari akun.')
}

const handleSubmit = async () => {
  const validResult = await refForm.value?.validate()
  if (!validResult?.valid) return

  let success = false
  if (tteInputMode.value === 'file') {
    const file = Array.isArray(tteFile.value) ? tteFile.value[0] : tteFile.value
    if (!file) return
    success = await store.dispatch('user/UpdateProfile', {
      email: form.value.email?.trim() || '',
      line_number: form.value.line_number?.trim() || '',
      tte_file: file,
    })
  } else {
    const trimmedTte = form.value.tte_link?.trim() || ''
    const serverTte = String(profile.value?.tte_link || '').trim()
    const isUnchangedRepositoryPreview = Boolean(
      serverTte &&
      trimmedTte === serverTte &&
      /\/repository\//i.test(trimmedTte),
    )

    const updatePayload = {
      email: form.value.email?.trim() || '',
      line_number: form.value.line_number?.trim() || '',
    }
    if (!isUnchangedRepositoryPreview) {
      updatePayload.tte_link = trimmedTte
    }

    success = await store.dispatch('user/UpdateProfile', updatePayload)
  }

  if (success) {
    syncFormFromProfile(profile.value)
    tteInputMode.value = 'url'
  }
}

onMounted(async () => {
  const data = await store.dispatch('user/GetProfile')
  syncFormFromProfile(data)
})
</script>
