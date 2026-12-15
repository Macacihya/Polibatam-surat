import axiosInstance from '@/utils/axios'
import moment from 'moment'
import { toast } from 'vue-sonner'

const parseBlobError = async error => {
  const data = error?.response?.data
  if (data instanceof Blob) {
    try {
      const text = await data.text()
      const parsed = JSON.parse(text)

      return parsed?.message || text
    } catch {
      return error?.message
    }
  }

  return data?.message || error?.message
}

const backup = {
  namespaced: true,
  state: {
    loading: {
      exporting: false,
      restoring: false,
    },
    lastRestoreResult: null,
  },
  mutations: {
    SET_IS_LOADING(state, { key, value }) {
      state.loading[key] = value
    },
    SET_RESTORE_RESULT(state, payload) {
      state.lastRestoreResult = payload
    },
  },
  actions: {
    ExportBackup: async context => {
      context.commit('SET_IS_LOADING', { key: 'exporting', value: true })

      try {
        const response = await axiosInstance({
          url: '/backup/export',
          method: 'POST',
          responseType: 'blob',
        })

        const disposition = response.headers?.['content-disposition'] || ''
        const filenameMatch = disposition.match(/filename="?([^"]+)"?/i)
        const filename = filenameMatch?.[1] || `polibatam-surat-backup-${moment().format('YYYYMMDD-HHmmss')}.zip`

        const blob = new Blob([response.data], { type: 'application/zip' })
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.setAttribute('download', filename)
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.URL.revokeObjectURL(url)

        toast.success(`Backup "${filename}" berhasil diunduh.`)

        return true
      } catch (error) {
        const msg = await parseBlobError(error)
        toast.error(msg || 'Gagal membuat atau mengunduh file backup.')

        return false
      } finally {
        context.commit('SET_IS_LOADING', { key: 'exporting', value: false })
      }
    },

    RestoreBackup: async (context, file) => {
      context.commit('SET_IS_LOADING', { key: 'restoring', value: true })
      context.commit('SET_RESTORE_RESULT', null)

      try {
        const formData = new FormData()
        formData.append('file', file)

        const result = await axiosInstance({
          url: '/backup/restore',
          method: 'POST',
          data: formData,
          headers: { 'Content-Type': 'multipart/form-data' },
        })

        const data = result.data?.data || null
        context.commit('SET_RESTORE_RESULT', data)
        toast.success(result.data?.message || 'Backup data dan dokumen berhasil dipulihkan.')

        return data
      } catch (error) {
        toast.error(error?.response?.data?.message || error?.message || 'Gagal memulihkan arsip backup.')

        return null
      } finally {
        context.commit('SET_IS_LOADING', { key: 'restoring', value: false })
      }
    },
  },
}

export default backup
