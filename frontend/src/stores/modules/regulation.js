import axiosInstance from '@/utils/axios'
import { toast } from 'vue-sonner'

const createDefaultForm = () => ({
  title: "",
  filepath: "",
  file: null,
  remove_file: false,
})

const buildRegulationFormData = payload => {
  const formData = new FormData()

  formData.append("title", payload.title || "")

  const rawFile = Array.isArray(payload.file) ? payload.file[0] : payload.file
  if (rawFile instanceof File) {
    formData.append("file", rawFile)
  } else if (payload.remove_file) {
    formData.append("remove_file", "true")
  }

  return formData
}

const regulation = {
  namespaced: true,
  state: {
    loading: {
      reports: false,
      report: false,
      generate: false,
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

    form: createDefaultForm(),
    form_import: [],
    is_update: false,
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

    SET_FORM(state, payload) {
      state.form[payload.key] = payload.value
    },
    SET_FORM_IMPORT(state, payload) {
      state.form_import = payload
    },
    RESET_FORM(state) {
      state.form = createDefaultForm()
      state.form_import = []
    },

    SET_IS_UPDATE(state, payload) {
      state.is_update = payload
    },
  },
  actions: {
    GetReports: async (context, params) => {
      context.commit("SET_IS_LOADING", {
        key: "reports",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/regulation`,
          method: "GET",
          params: {
            page: context.state.table_options.page,
            page_size: context.state.table_options.page_size,
            search: context.state.table_options.search,

            ...params,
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
        toast.error(error.response.data.message)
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
          url: `/regulation/${id}`,
          method: "GET",
        })

        context.commit("SET_REPORT", result.data.data)
      } catch (error) {
        toast.error(error.response.data.message)
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "report",
          value: false,
        })
      }
    },
    Create: async context => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      })

      try {
        const formData = buildRegulationFormData(context.state.form)

        const result = await axiosInstance({
          url: `/regulation`,
          method: "POST",
          headers: {
            "Content-Type": "multipart/form-data",
          },
          data: formData,
        })

        toast.success(result.data.message)
        context.dispatch("GetReports")
        
        return true
      } catch (error) {
        toast.error(error.response?.data?.message || "Gagal menambah regulasi")
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        })
      }
    },
    SetFormUpdate: async (context, id) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/regulation/${id}`,
          method: "GET",
        })

        const data = result.data.data

        context.state.form = {
          title: data.title || "",
          filepath: data.filepath || "",
          file: null,
          remove_file: false,
        }

        context.commit("SET_IS_UPDATE", id)
      } catch (error) {
        toast.error(error.response?.data?.message || "Gagal memuat data regulasi")
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        })
      }
    },
    BulkCreate: async context => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/regulation/bulk`,
          method: "POST",
          data: context.state.form_import,
        })

        toast.success(result.data.message)
        context.dispatch("GetReports")
        
        return true
      } catch (error) {
        toast.error(error.response.data.message)
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        })
      }
    },
    Update: async (context, id) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      })

      try {
        const formData = buildRegulationFormData(context.state.form)

        const result = await axiosInstance({
          url: `/regulation/${id}`,
          method: "PUT",
          headers: {
            "Content-Type": "multipart/form-data",
          },
          data: formData,
        })

        toast.success(result.data.message)
        context.dispatch("GetReports")
        
        return true
      } catch (error) {
        toast.error(error.response?.data?.message || "Gagal memperbarui regulasi")
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        })
      }
    },
    Delete: async (context, id) => {
      context.commit("SET_IS_LOADING", {
        key: "report",
        value: true,
      })

      try {
        const result = await axiosInstance({
          url: `/regulation/${id}`,
          method: "DELETE",
        })

        toast.success(result.data.message)
        context.dispatch("GetReports")
        
        return true
      } catch (error) {
        toast.error(error.response.data.message)
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "report",
          value: false,
        })
      }
    },
  },
}

export default regulation
