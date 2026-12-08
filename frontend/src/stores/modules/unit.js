import axiosInstance from '@/utils/axios'
import { toast } from 'vue-sonner'

const getErrMsg = (error, fallback) => error?.response?.data?.message || error?.message || fallback

const unit = {
  namespaced: true,
  state: {
    loading: {
      reports: false,
      report: false,
      generate: false,
      form: false,
      delete: false,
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
          url: `/unit`,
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
        toast.error(getErrMsg(error, "Gagal memuat data unit."))
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "reports",
          value: false,
        })
      }
    },
    GetReport: async (context, id) => {
      context.commit("SET_IS_LOADING", {
        key: "report",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/unit/${id}`,
          method: "GET",
        })

        context.commit("SET_REPORT", result.data.data)
      } catch (error) {
        toast.error(getErrMsg(error, "Gagal memuat detail unit."))
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "report",
          value: false,
        })
      }
    },
    CreateUnit: async (context, payload) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/unit`,
          method: "POST",
          data: payload,
        })

        toast.success(result.data?.message || "Unit berhasil ditambahkan.")
        await context.dispatch("GetReports")

        return true
      } catch (error) {
        toast.error(getErrMsg(error, "Gagal menambahkan unit."))

        return false
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        })
      }
    },
    UpdateUnit: async (context, { id, data }) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/unit/${id}`,
          method: "PUT",
          data,
        })

        toast.success(result.data?.message || "Unit berhasil diperbarui.")
        await context.dispatch("GetReports")

        return true
      } catch (error) {
        toast.error(getErrMsg(error, "Gagal memperbarui unit."))

        return false
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        })
      }
    },
    DeleteUnit: async (context, id) => {
      context.commit("SET_IS_LOADING", {
        key: "delete",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/unit/${id}`,
          method: "DELETE",
        })

        toast.success(result.data?.message || "Unit berhasil dihapus.")
        await context.dispatch("GetReports")

        return true
      } catch (error) {
        toast.error(getErrMsg(error, "Gagal menghapus unit."))

        return false
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "delete",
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
          url: `/unit/generate`,
          method: "POST",
        })

        toast.success("Data generated successfully")
        await context.dispatch("GetReports")

      } catch (error) {
        toast.error(getErrMsg(error, "Gagal generate data unit."))
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "generate",
          value: false,
        })
      }
    },
  },
}

export default unit
