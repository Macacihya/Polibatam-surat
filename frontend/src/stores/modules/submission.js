import axiosInstance from "@/utils/axios";
import moment from "moment";
import { toast } from "vue-sonner";

const form = {
  title: "",
  type: "",
  is_attachment: false,
  filepath_attachment: "",
  pickup_plan: moment().format("YYYY-MM-DD"),

  template_id: null,
  template_values: null,
  document_source: "TEMPLATE", // "TEMPLATE" | "UPLOAD" | "BLANK"
  editor_content: "",

  list_consider: [""],
  list_observe: [""],
  list_decide: [""],

  users: [],
  units: [],
  groups: [],

  // status
  status: "DRAFT",

  // publish / word docx path
  filepath: "",
  code: "",
  date: "",
};

const submission = {
  namespaced: true,
  state: {
    loading: {
      reports: false,
      report: false,
      form: false,
      template: false,
      document: false,
    },
    meta: {
      DRAFT: 0,
      POSTED: 0,
      APPROVED: 0,
      PUBLISHED: 0,
      REJECTED: 0,
      ALL: 0,
    },
    table_options: {
      search: "",
      page: 1,
      page_size: 10,
      total_items: 0,
      total_pages: 0,
    },
    form: { ...form },
    is_update: "",

    reports: [],
    report: "",
  },
  mutations: {
    SET_IS_LOADING(state, payload) {
      state.loading[payload.key] = payload.value;
    },
    SET_OPTIONS_TABLE(state, payload) {
      Object.assign(state.table_options, payload);
    },
    SET_META(state, payload) {
      Object.assign(state.meta, payload);
    },

    SET_FORM(state, payload) {
      state.form[payload.key] = payload.value;
    },
    RESET_FORM(state) {
      state.form = { ...form };
    },
    SET_IS_UPDATE(state, payload) {
      state.is_update = payload;
    },

    SET_REPORTS(state, payload) {
      state.reports = payload;
    },
    SET_REPORT(state, payload) {
      state.report = payload;
    },
  },
  actions: {
    GetReports: async (context, params) => {
      context.commit("SET_IS_LOADING", {
        key: "reports",
        value: true,
      });

      try {
        const result = await axiosInstance({
          url: `/submission`,
          method: "GET",
          params: {
            page: context.state.table_options.page,
            page_size: context.state.table_options.page_size,
            search: context.state.table_options.search,

            status: params?.status,
          },
        });

        context.commit("SET_REPORTS", result.data.data);

        context.commit("SET_OPTIONS_TABLE", {
          page: result.data.pagination.page,
          page_size: result.data.pagination.page_size,
          total_items: result.data.pagination.total_items,
          total_pages: result.data.pagination.total_pages,
        });

        context.commit("SET_META", {
          DRAFT: result.data.meta.DRAFT,
          POSTED: result.data.meta.POSTED,
          APPROVED: result.data.meta.APPROVED,
          PUBLISHED: result.data.meta.PUBLISHED,
          REJECTED: result.data.meta.REJECTED,
          ALL: result.data.meta.ALL,
        });
      } catch (error) {
        console.log(error);
        toast.error(error.response?.data?.message || "Gagal memuat daftar pengajuan");
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "reports",
          value: false,
        });
      }
    },
    GetReport: async (context, submission_id) => {
      context.commit("SET_IS_LOADING", {
        key: "report",
        value: true,
      });

      try {
        const result = await axiosInstance({
          url: `/submission/${submission_id}`,
          method: "GET",
        });

        context.commit("SET_REPORT", result.data.data);
        return result.data.data;
      } catch (error) {
        toast.error(error.response?.data?.message || "Gagal memuat detail pengajuan");
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "report",
          value: false,
        });
      }
    },

    // Word Document Helper Actions
    FetchTemplates: async (context) => {
      try {
        const result = await axiosInstance({
          url: `/templates`,
          method: "GET",
          params: { is_active: true },
        });
        return result.data.data || [];
      } catch (error) {
        console.error("FetchTemplates error:", error);
        return [];
      }
    },
    LoadTemplateContent: async (context, { id, title, pickup_plan }) => {
      context.commit("SET_IS_LOADING", {
        key: "template",
        value: true,
      });
      try {
        const result = await axiosInstance({
          url: `/templates/${id}/content`,
          method: "GET",
          params: { title, pickup_plan },
        });
        return result.data.data;
      } catch (error) {
        console.error("LoadTemplateContent error:", error);
        toast.error(error.response?.data?.message || "Gagal memuat isi template Word");
        throw error;
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "template",
          value: false,
        });
      }
    },
    UploadDraftDocx: async (context, file) => {
      context.commit("SET_IS_LOADING", {
        key: "document",
        value: true,
      });
      try {
        const formData = new FormData();
        formData.append("file", file);

        const result = await axiosInstance({
          url: `/submission/draft-document`,
          method: "POST",
          headers: {
            "Content-Type": "multipart/form-data",
          },
          data: formData,
        });
        toast.success("File Word berhasil diunggah dan dimuat");
        return result.data.data;
      } catch (error) {
        console.error("UploadDraftDocx error:", error);
        toast.error(error.response?.data?.message || "Gagal mengunggah file Word");
        throw error;
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "document",
          value: false,
        });
      }
    },
    SaveDraftDocument: async (context, { html, template_id, existing_filepath }) => {
      try {
        const result = await axiosInstance({
          url: `/submission/draft-document`,
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          data: {
            html,
            template_id: template_id || undefined,
            existing_filepath: existing_filepath || undefined,
          },
        });
        return result.data.data;
      } catch (error) {
        console.error("SaveDraftDocument error:", error);
        throw error;
      }
    },
    FetchSubmissionDocument: async (context, submission_id) => {
      context.commit("SET_IS_LOADING", {
        key: "document",
        value: true,
      });
      try {
        const result = await axiosInstance({
          url: `/submission/${submission_id}/document`,
          method: "GET",
        });
        return result.data.data;
      } catch (error) {
        console.error("FetchSubmissionDocument error:", error);
        return null;
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "document",
          value: false,
        });
      }
    },

    Create: async (context) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      });

      try {
        const payload = { ...context.state.form };

        // If editor_content exists, sync to .docx draft first
        if (payload.editor_content && payload.editor_content.replace(/<[^>]*>/g, "").trim() !== "") {
          try {
            const draftRes = await context.dispatch("SaveDraftDocument", {
              html: payload.editor_content,
              template_id: payload.template_id,
              existing_filepath: payload.filepath,
            });
            if (draftRes?.filepath) {
              payload.filepath = draftRes.filepath;
            }
          } catch (draftErr) {
            console.warn("Draft document generation fallback:", draftErr);
          }
        }

        const submitData = {
          ...payload,
          template_values: payload.template_values ? JSON.stringify(payload.template_values) : undefined,
          filepath_attachment: Array.isArray(payload.filepath_attachment) && payload.filepath_attachment.length > 0
            ? payload.filepath_attachment[0]
            : (typeof payload.filepath_attachment === "string" ? payload.filepath_attachment : null),
        };

        const result = await axiosInstance({
          url: `/submission`,
          method: "POST",
          headers: {
            "Content-Type": "multipart/form-data",
          },
          data: submitData,
        });

        context.dispatch("GetReports");
        toast.success(result.data.message || "Pengajuan berhasil disimpan");

        return result.data.data || true;
      } catch (error) {
        toast.error(error.response?.data?.message || "Gagal membuat pengajuan");
        throw error;
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        });
      }
    },

    SetFormUpdate: async (context, submission_id) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      });

      try {
        const result = await axiosInstance({
          url: `/submission/${submission_id}`,
          method: "GET",
        });

        const data = result.data.data;

        const no = data.no ? data.no.toString().padStart(3, "0") : "001";
        const date = moment().format("MM/YYYY");

        // Fetch document content (HTML from draft-document or .docx)
        let docHtml = data.editor_content || "";
        let docSource = data.document_source || "TEMPLATE";
        let docFilepath = data.filepath || "";

        try {
          const docData = await context.dispatch("FetchSubmissionDocument", submission_id);
          if (docData) {
            if (docData.html) docHtml = docData.html;
            if (docData.document_source) docSource = docData.document_source;
            if (docData.filepath) docFilepath = docData.filepath;
          }
        } catch (docErr) {
          console.warn("Could not fetch document content:", docErr);
        }

        context.state.form = {
          title: data.title,
          type: data.type,
          template_id: data.template_id || null,
          template_values: data.template_values || null,
          document_source: docSource,
          editor_content: docHtml,
          filepath: docFilepath,

          is_attachment: Boolean(data.is_attachment),
          filepath_attachment: null,
          pickup_plan: data.pickup_plan ? moment(data.pickup_plan).format("YYYY-MM-DD") : moment().format("YYYY-MM-DD"),
          list_consider: data.list_consider || [""],
          list_observe: data.list_observe || [""],
          list_decide: data.list_decide || [""],

          groups: data.groups?.map((item) => item.group_id) || [],
          users: data.users?.map((item) => item.user_id) || [],
          units: data.units?.map((item) => item.unit_name) || [],

          status: data.status,
          reject_remarks: data.logs?.find((l) => l.status === "REJECTED")?.reject_remarks || "",

          code: `${no}/K/PL29/${date}`,
          date: moment().format("YYYY-MM-DD"),
        };

        context.commit("SET_IS_UPDATE", submission_id);
        return data;
      } catch (error) {
        console.log(error);
        toast.error(error.response?.data?.message || "Gagal memuat data pengajuan");
        throw error;
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        });
      }
    },

    Update: async (context, submission_id) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      });

      try {
        const payload = { ...context.state.form };

        // If editor_content exists, sync to .docx draft first
        if (payload.editor_content && payload.editor_content.replace(/<[^>]*>/g, "").trim() !== "") {
          try {
            const draftRes = await context.dispatch("SaveDraftDocument", {
              html: payload.editor_content,
              template_id: payload.template_id,
              existing_filepath: payload.filepath,
            });
            if (draftRes?.filepath) {
              payload.filepath = draftRes.filepath;
            }
          } catch (draftErr) {
            console.warn("Draft document generation fallback:", draftErr);
          }
        }

        const submitData = {
          ...payload,
          template_values: payload.template_values ? JSON.stringify(payload.template_values) : undefined,
          filepath_attachment: Array.isArray(payload.filepath_attachment) && payload.filepath_attachment.length > 0
            ? payload.filepath_attachment[0]
            : (typeof payload.filepath_attachment === "string" ? payload.filepath_attachment : null),
        };

        const result = await axiosInstance({
          url: `/submission/${submission_id}`,
          method: "PUT",
          headers: {
            "Content-Type": "multipart/form-data",
          },
          data: submitData,
        });

        context.dispatch("GetReports");
        toast.success(result.data.message || "Pengajuan berhasil diperbarui");

        return result.data.data || true;
      } catch (error) {
        console.log(error);
        toast.error(error.response?.data?.message || "Gagal memperbarui pengajuan");
        throw error;
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        });
      }
    },

    Delete: async (context, submission_id) => {
      context.commit("SET_IS_LOADING", {
        key: "report",
        value: true,
      });

      try {
        const result = await axiosInstance({
          url: `/submission/${submission_id}`,
          method: "DELETE",
        });

        context.dispatch("GetReports");
        toast.success(result.data.message || "Pengajuan berhasil dihapus");

        return true;
      } catch (error) {
        toast.error(error.response?.data?.message || "Gagal menghapus pengajuan");
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "report",
          value: false,
        });
      }
    },

    UpdateStatus: async (context, payload) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      });

      try {
        const result = await axiosInstance({
          url: `/submission/status/${payload.id}`,
          method: "PUT",
          data: {
            status: payload.status,
            reject_remarks: payload?.reject_remarks,
          },
        });

        context.dispatch("GetReports");
        toast.success(result.data.message || "Status pengajuan berhasil diperbarui");

        return true;
      } catch (error) {
        toast.error(error.response?.data?.message || "Gagal memperbarui status");
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        });
      }
    },

    Publish: async (context, submission_id) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      });

      try {
        const payload = context.state.form;

        const result = await axiosInstance({
          url: `/submission/publish/${submission_id}`,
          method: "PUT",
          headers: {
            "Content-Type": "multipart/form-data",
          },
          data: {
            ...payload,
            filepath: Array.isArray(payload.filepath) && payload.filepath.length > 0
              ? payload.filepath[0]
              : (payload.filepath instanceof File ? payload.filepath : payload.filepath),
          },
        });

        context.dispatch("GetReports");
        toast.success(result.data.message || "Surat Keputusan berhasil diterbitkan");

        return true;
      } catch (error) {
        console.log(error);
        toast.error(error.response?.data?.message || "Gagal menerbitkan surat");
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "form",
          value: false,
        });
      }
    },
  },
};

export default submission;
