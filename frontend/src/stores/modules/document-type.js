import axiosInstance from '@/utils/axios'
import { toast } from 'vue-sonner'

const getErrMsg = (error, fallback) => {
  if (error?.response?.status === 403) {
    return error.response?.data?.message || 'Akses ditolak (403): Hanya Admin yang diizinkan mengelola jenis naskah dinas.'
  }

  return error?.response?.data?.message || error?.message || fallback
}

const documentType = {
  namespaced: true,
  state: {
    loading: {
      items: false,
      active: false,
      action: false,
    },
    items: [],
    activeItems: [],
    filter: {
      search: '',
      is_active: undefined,
    },
  },
  mutations: {
    SET_IS_LOADING(state, { key, value }) {
      state.loading[key] = value
    },
    SET_ITEMS(state, payload) {
      state.items = payload || []
    },
    SET_ACTIVE_ITEMS(state, payload) {
      state.activeItems = payload || []
    },
    SET_FILTER(state, payload) {
      state.filter = { ...state.filter, ...payload }
    },
  },
  actions: {
    GetDocumentTypes: async (context, params) => {
      context.commit('SET_IS_LOADING', { key: 'items', value: true })

      try {
        if (params !== undefined) {
          context.commit('SET_FILTER', {
            search: params.search || '',
            is_active: params.is_active,
          })
        }

        const raw = params !== undefined ? params : context.state.filter
        const queryParams = {}
        if (raw.search) queryParams.search = raw.search
        if (raw.is_active !== undefined && raw.is_active !== null) queryParams.is_active = raw.is_active

        const result = await axiosInstance({
          url: '/document-types',
          method: 'GET',
          params: queryParams,
        })

        const data = result.data?.data || []
        context.commit('SET_ITEMS', data)

        if (raw.is_active === true) {
          context.commit('SET_ACTIVE_ITEMS', data)
        }

        return data
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal memuat master jenis naskah dinas.'))

        return []
      } finally {
        context.commit('SET_IS_LOADING', { key: 'items', value: false })
      }
    },

    FetchActiveDocumentTypes: async context => {
      context.commit('SET_IS_LOADING', { key: 'active', value: true })

      try {
        const result = await axiosInstance({
          url: '/document-types',
          method: 'GET',
          params: { is_active: true },
        })

        const data = result.data?.data || []
        context.commit('SET_ACTIVE_ITEMS', data)

        return data
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal memuat jenis naskah dinas aktif.'))

        return []
      } finally {
        context.commit('SET_IS_LOADING', { key: 'active', value: false })
      }
    },

    CreateDocumentType: async (context, payloadOrOptions) => {
      context.commit('SET_IS_LOADING', { key: 'action', value: true })

      const isWrapped = Boolean(payloadOrOptions && payloadOrOptions.data)
      const data = isWrapped ? payloadOrOptions.data : payloadOrOptions
      const refreshParams = isWrapped ? payloadOrOptions.refreshParams : undefined

      try {
        const result = await axiosInstance({
          url: '/document-types',
          method: 'POST',
          data,
        })

        toast.success(result.data?.message || 'Jenis naskah dinas berhasil ditambahkan.')
        await Promise.all([
          context.dispatch('GetDocumentTypes', refreshParams),
          context.dispatch('FetchActiveDocumentTypes'),
        ])

        return true
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal menambahkan jenis naskah dinas.'))

        return false
      } finally {
        context.commit('SET_IS_LOADING', { key: 'action', value: false })
      }
    },

    UpdateDocumentType: async (context, { id, data, refreshParams }) => {
      context.commit('SET_IS_LOADING', { key: 'action', value: true })

      try {
        const result = await axiosInstance({
          url: `/document-types/${id}`,
          method: 'PUT',
          data,
        })

        toast.success(result.data?.message || 'Jenis naskah dinas berhasil diperbarui.')
        await Promise.all([
          context.dispatch('GetDocumentTypes', refreshParams),
          context.dispatch('FetchActiveDocumentTypes'),
        ])

        return true
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal memperbarui jenis naskah dinas.'))
        await context.dispatch('GetDocumentTypes', refreshParams)

        return false
      } finally {
        context.commit('SET_IS_LOADING', { key: 'action', value: false })
      }
    },

    DeleteDocumentType: async (context, { id, refreshParams }) => {
      context.commit('SET_IS_LOADING', { key: 'action', value: true })

      try {
        const result = await axiosInstance({
          url: `/document-types/${id}`,
          method: 'DELETE',
        })

        toast.success(result.data?.message || 'Jenis naskah dinas berhasil dihapus.')
        await Promise.all([
          context.dispatch('GetDocumentTypes', refreshParams),
          context.dispatch('FetchActiveDocumentTypes'),
        ])

        return true
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal menghapus jenis naskah dinas.'))

        return false
      } finally {
        context.commit('SET_IS_LOADING', { key: 'action', value: false })
      }
    },
  },
}

export default documentType
