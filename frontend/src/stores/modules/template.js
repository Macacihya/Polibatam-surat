import axiosInstance from "@/utils/axios";
import { toast } from "vue-sonner";

const getTemplateErrMsg = (error, fallback) => {
  if (error?.response?.status === 403) {
    return error.response?.data?.message || "Akses ditolak (403): Hanya Admin yang diizinkan mengelola template.";
  }

  return error?.response?.data?.message || error?.message || fallback;
};

const template = {
  namespaced: true,
  state: {
    loading: {
      templates: false,
      template: false,
      action: false,
    },
    templates: [],
    template: null,
    filter: {
      search: "",
      type: null,
      is_active: undefined,
    },
  },
  mutations: {
    SET_IS_LOADING(state, { key, value }) {
      state.loading[key] = value;
    },
    SET_TEMPLATES(state, payload) {
      state.templates = payload;
    },
    SET_TEMPLATE(state, payload) {
      state.template = payload;
    },
    SET_FILTER(state, payload) {
      state.filter = { ...state.filter, ...payload };
    },
  },
  actions: {
    GetTemplates: async (context, params) => {
      context.commit("SET_IS_LOADING", { key: "templates", value: true });

      try {
        if (params !== undefined) {
          context.commit("SET_FILTER", {
            search: params.search || "",
            type: params.type || null,
            is_active: params.is_active,
          });
        }

        const raw = params !== undefined ? params : context.state.filter;
        const queryParams = {};
        if (raw.search) queryParams.search = raw.search;
        if (raw.type && raw.type !== "Semua" && raw.type !== "null") queryParams.type = raw.type;
        if (raw.is_active !== undefined && raw.is_active !== null) queryParams.is_active = raw.is_active;

        const result = await axiosInstance({
          url: "/templates",
          method: "GET",
          params: queryParams,
        });

        context.commit("SET_TEMPLATES", result.data.data || []);
        return result.data.data;
      } catch (error) {
        toast.error(getTemplateErrMsg(error, "Gagal mengambil daftar template"));
      } finally {
        context.commit("SET_IS_LOADING", { key: "templates", value: false });
      }
    },

    GetTemplate: async (context, id) => {
      context.commit("SET_IS_LOADING", { key: "template", value: true });

      try {
        const result = await axiosInstance({
          url: `/templates/${id}`,
          method: "GET",
        });

        context.commit("SET_TEMPLATE", result.data.data);
        return result.data.data;
      } catch (error) {
        toast.error(getTemplateErrMsg(error, "Gagal mengambil detail template"));
      } finally {
        context.commit("SET_IS_LOADING", { key: "template", value: false });
      }
    },

    CreateTemplate: async (context, formData) => {
      context.commit("SET_IS_LOADING", { key: "action", value: true });

      try {
        const result = await axiosInstance({
          url: "/templates",
          method: "POST",
          data: formData,
          headers: {
            "Content-Type": "multipart/form-data",
          },
        });

        toast.success(result.data.message || "Template berhasil dibuat");
        await context.dispatch("GetTemplates");
        return true;
      } catch (error) {
        toast.error(getTemplateErrMsg(error, "Gagal membuat template"));
        return false;
      } finally {
        context.commit("SET_IS_LOADING", { key: "action", value: false });
      }
    },

    UpdateTemplate: async (context, { id, formData }) => {
      context.commit("SET_IS_LOADING", { key: "action", value: true });

      try {
        const result = await axiosInstance({
          url: `/templates/${id}`,
          method: "PUT",
          data: formData,
          headers: formData instanceof FormData ? { "Content-Type": "multipart/form-data" } : {},
        });

        toast.success(result.data.message || "Template berhasil diperbarui");
        await context.dispatch("GetTemplates");
        return true;
      } catch (error) {
        toast.error(getTemplateErrMsg(error, "Gagal memperbarui template"));
        return false;
      } finally {
        context.commit("SET_IS_LOADING", { key: "action", value: false });
      }
    },

    ToggleStatus: async (context, { id, is_active }) => {
      try {
        await axiosInstance({
          url: `/templates/${id}`,
          method: "PUT",
          data: { is_active },
        });

        toast.success(`Template ${is_active ? "diaktifkan" : "dinonaktifkan"}`);
        await context.dispatch("GetTemplates");
        return true;
      } catch (error) {
        toast.error(getTemplateErrMsg(error, "Gagal mengubah status template"));
        await context.dispatch("GetTemplates");
        return false;
      }
    },

    DeleteTemplate: async (context, id) => {
      context.commit("SET_IS_LOADING", { key: "action", value: true });

      try {
        const result = await axiosInstance({
          url: `/templates/${id}`,
          method: "DELETE",
        });

        toast.success(result.data.message || "Template berhasil dihapus");
        await context.dispatch("GetTemplates");
        return true;
      } catch (error) {
        toast.error(getTemplateErrMsg(error, "Gagal menghapus template"));
        return false;
      } finally {
        context.commit("SET_IS_LOADING", { key: "action", value: false });
      }
    },
  },
};

export default template;
