import axiosInstance from '@/utils/axios'
import { toast } from 'vue-sonner'

const getErrMsg = (error, fallback) => {
  if (error?.response?.status === 403) {
    return error.response?.data?.message || 'Akses ditolak (403): Anda tidak memiliki izin untuk pengaturan penomoran.'
  }

  return error?.response?.data?.message || error?.message || fallback
}

const numbering = {
  namespaced: true,
  state: {
    loading: {
      patterns: false,
      preview: false,
      action: false,
    },
    patterns: [],
    preview: null,
  },
  mutations: {
    SET_IS_LOADING(state, { key, value }) {
      state.loading[key] = value
    },
    SET_PATTERNS(state, payload) {
      state.patterns = payload || []
    },
    SET_PREVIEW(state, payload) {
      state.preview = payload || null
    },
  },
  actions: {
    GetPatterns: async context => {
      context.commit('SET_IS_LOADING', { key: 'patterns', value: true })

      try {
        const result = await axiosInstance({
          url: '/numbering',
          method: 'GET',
        })

        const data = result.data?.data || []
        context.commit('SET_PATTERNS', data)

        return data
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal memuat pola penomoran surat.'))

        return []
      } finally {
        context.commit('SET_IS_LOADING', { key: 'patterns', value: false })
      }
    },

    PreviewNumber: async (context, { type, unit } = {}) => {
      context.commit('SET_IS_LOADING', { key: 'preview', value: true })

      try {
        const result = await axiosInstance({
          url: '/numbering/preview',
          method: 'GET',
          params: {
            type: type || 'SURAT_KEPUTUSAN',
            ...(unit ? { unit } : {}),
          },
        })

        const data = result.data?.data || null
        context.commit('SET_PREVIEW', data)

        return data
      } catch (error) {
        console.warn('PreviewNumber error:', error)

        return null
      } finally {
        context.commit('SET_IS_LOADING', { key: 'preview', value: false })
      }
    },

    CreatePattern: async (context, payload) => {
      context.commit('SET_IS_LOADING', { key: 'action', value: true })

      try {
        const result = await axiosInstance({
          url: '/numbering',
          method: 'POST',
          data: payload,
        })

        toast.success(result.data?.message || 'Pola penomoran berhasil ditambahkan.')
        await context.dispatch('GetPatterns')

        return true
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal menambahkan pola penomoran.'))

        return false
      } finally {
        context.commit('SET_IS_LOADING', { key: 'action', value: false })
      }
    },

    UpdatePattern: async (context, { id, data }) => {
      context.commit('SET_IS_LOADING', { key: 'action', value: true })

      try {
        const result = await axiosInstance({
          url: `/numbering/${id}`,
          method: 'PUT',
          data,
        })

        toast.success(result.data?.message || 'Pola penomoran berhasil diperbarui.')
        await context.dispatch('GetPatterns')

        return true
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal memperbarui pola penomoran.'))
        await context.dispatch('GetPatterns')

        return false
      } finally {
        context.commit('SET_IS_LOADING', { key: 'action', value: false })
      }
    },

    DeletePattern: async (context, id) => {
      context.commit('SET_IS_LOADING', { key: 'action', value: true })

      try {
        const result = await axiosInstance({
          url: `/numbering/${id}`,
          method: 'DELETE',
        })

        toast.success(result.data?.message || 'Pola penomoran berhasil dihapus.')
        await context.dispatch('GetPatterns')

        return true
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal menghapus pola penomoran.'))

        return false
      } finally {
        context.commit('SET_IS_LOADING', { key: 'action', value: false })
      }
    },
  },
}

export default numbering
