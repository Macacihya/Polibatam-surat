import axiosInstance from '@/utils/axios'
import { getCurrentUser } from '@/utils/utils'
import { toast } from 'vue-sonner'

const getErrMsg = (error, fallback) => error?.response?.data?.message || error?.message || fallback

const user = {
  namespaced: true,
  state: {
    loading: {
      reports: false,
      report: false,
      generate: false,
      form: false,
      delete: false,
      update_role: false,
    },
    table_options: {
      search: "",
      page: 1,
      page_size: 10,
      total_items: 0,
      total_pages: 0,
    },
    reports: [],
    report: {},
  },
  mutations: {
    SET_IS_LOADING(state, payload) {
      state.loading[payload.key] = payload.value
    },
    SET_OPTIONS_TABLE(state, payload) {
      Object.assign(state.table_options, payload)
    },
    SET_REPORTS(state, payload) {
      state.reports = payload
    },
    SET_REPORT(state, payload) {
      state.report = payload
    },
  },
  actions: {
    GetReports: async context => {
      context.commit("SET_IS_LOADING", {
        key: "reports",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/user`,
          method: "GET",
          params: {
            page: context.state.table_options.page,
            page_size: context.state.table_options.page_size,
            search: context.state.table_options.search,
          },
        })

        context.commit("SET_REPORTS", result.data.data)

        context.commit("SET_OPTIONS_TABLE", {
          page: result.data.pagination.page,
          page_size: result.data.pagination.page_size,
          total_items: result.data.pagination.total_items,
          total_pages: result.data.pagination.total_pages,
        })
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal memuat data pegawai'))
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "reports",
          value: false,
        })
      }
    },
    GetReport: async (context, nip) => {
      context.commit("SET_IS_LOADING", {
        key: "report",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/user/${nip}`,
          method: "GET",
        })

        let entries = Object.entries(result.data.data)
        let data = []
        entries.forEach(item => {
          data.push({
            key: item[0],
            value: item[1],
          })
        })

        context.commit("SET_REPORT", data)
      } catch (error) {
        toast.error(getErrMsg(error, 'Gagal memuat detail pegawai'))
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "report",
          value: false,
        })
      }
    },
    CreateUser: async (context, payload) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/user`,
          method: "POST",
          data: payload,
        })

        toast.success(result.data.message || "Pengguna berhasil ditambahkan.")
        await context.dispatch("GetReports")

        return true
      } catch (error) {
        toast.error(getErrMsg(error, "Gagal menambahkan pengguna."))

        return false
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        })
      }
    },
    UpdateUser: async (context, { id, data }) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/user/${id}`,
          method: "PUT",
          data,
        })

        toast.success(result.data.message || "Data pengguna berhasil diperbarui.")
        await context.dispatch("GetReports")

        const me = getCurrentUser()
        if (me && (me.id === id || me.nip === id)) {
          context.dispatch("app/fetchProfile", null, { root: true })
        }

        return true
      } catch (error) {
        toast.error(getErrMsg(error, "Gagal memperbarui data pengguna."))

        return false
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        })
      }
    },
    DeleteUser: async (context, id) => {
      context.commit("SET_IS_LOADING", {
        key: "delete",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/user/${id}`,
          method: "DELETE",
        })

        toast.success(result.data.message || "Pengguna berhasil dinonaktifkan/dihapus.")
        await context.dispatch("GetReports")

        return true
      } catch (error) {
        toast.error(getErrMsg(error, "Gagal menghapus pengguna."))

        return false
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "delete",
          value: false,
        })
      }
    },
    UpdateRole: async (context, { nip, role }) => {
      context.commit("SET_IS_LOADING", {
        key: "update_role",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/user/role/${nip}`,
          method: "PUT",
          data: { role },
        })

        toast.success(result.data.message || "Role pengguna berhasil diperbarui.")
        await context.dispatch("GetReports")

        const me = getCurrentUser()
        if (me && (me.nip === nip || me.id === nip)) {
          context.dispatch("app/fetchProfile", null, { root: true })
        }

        return true
      } catch (error) {
        toast.error(getErrMsg(error, "Gagal memperbarui role pengguna."))

        return false
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "update_role",
          value: false,
        })
      }
    },
    Generate: async context => {
      context.commit("SET_IS_LOADING", {
        key: "generate",
        value: true,
      })

      try {
        await axiosInstance({
          url: `/user/generate`,
          method: "POST",
        })

        toast.success("Data generated successfully")
        await context.dispatch("GetReports")
      } catch (error) {
        toast.error(getErrMsg(error, "Gagal sinkronisasi data pegawai."))
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "generate",
          value: false,
        })
      }
    },
  },
}

export default user
