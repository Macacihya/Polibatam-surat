import axiosInstance from "@/utils/axios";
import moment from "moment";
import { toast } from "vue-sonner";

const createDefaultForm = () => ({
  title: "",
  type: "",
  is_attachment: false,
  filepath_attachment: [],
  existing_attachments: [],
  pickup_plan: moment().format("YYYY-MM-DD"),

  template_id: null,
  template_values: {},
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
  auto_number: false,
  date: "",
});

const buildSubmissionFormData = (payload, { isUpdate = false } = {}) => {
  const formData = new FormData();

  formData.append("title", payload.title || "");
  formData.append("type", payload.type || "");
  if (payload.pickup_plan) formData.append("pickup_plan", payload.pickup_plan);
  formData.append("status", payload.status || "DRAFT");

  if (payload.template_id) formData.append("template_id", payload.template_id);
  if (payload.template_values) {
    formData.append(
      "template_values",
      typeof payload.template_values === "string"
        ? payload.template_values
        : JSON.stringify(payload.template_values)
    );
  }
  if (payload.document_source) formData.append("document_source", payload.document_source);
  if (payload.editor_content) formData.append("editor_content", payload.editor_content);
  if (payload.filepath) formData.append("filepath", payload.filepath);
  if (payload.remarks) formData.append("remarks", payload.remarks);

  formData.append("users", JSON.stringify(payload.users || []));
  formData.append("groups", JSON.stringify(payload.groups || []));
  formData.append("units", JSON.stringify(payload.units || []));

  for (const field of ["list_consider", "list_observe", "list_decide"]) {
    const arr = Array.isArray(payload[field]) ? payload[field] : [];
    arr.forEach((item) => {
      formData.append(`${field}[]`, item || "");
    });
  }

  const rawFiles = Array.isArray(payload.filepath_attachment)
    ? payload.filepath_attachment
    : payload.filepath_attachment
    ? [payload.filepath_attachment]
    : [];
  const newFiles = rawFiles.filter((f) => f instanceof File);

  newFiles.forEach((file) => {
    formData.append("filepath_attachment", file);
  });

  if (isUpdate) {
    const existingList = payload.existing_attachments || [];
    const hasKeptLegacy = existingList.some((a) => a && !a.id);
    if (!hasKeptLegacy) {
      const keptIds = existingList
        .map((a) => a?.id)
        .filter(Boolean);
      formData.append("keep_attachment_ids", JSON.stringify(keptIds));
    }
  }

  const hasAttachments =
    newFiles.length > 0 ||
    (isUpdate && (payload.existing_attachments || []).length > 0) ||
    Boolean(payload.is_attachment);
  formData.append("is_attachment", String(hasAttachments));

  return formData;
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
      versions: false,
    },
    meta: {
      DRAFT: 0,
      POSTED: 0,
      REVISION: 0,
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
    filter: {
      status: undefined,
      type: undefined,
    },
    form: createDefaultForm(),
    is_update: "",

    reports: [],
    report: "",
    versions: [],
  },
  mutations: {
    SET_IS_LOADING(state, payload) {
      state.loading[payload.key] = payload.value;
    },
    SET_OPTIONS_TABLE(state, payload) {
      Object.assign(state.table_options, payload);
    },
    SET_FILTER(state, payload) {
      Object.assign(state.filter, payload);
    },
    SET_META(state, payload) {
      Object.assign(state.meta, payload);
    },

    SET_FORM(state, payload) {
      state.form[payload.key] = payload.value;
    },
    RESET_FORM(state) {
      state.form = createDefaultForm();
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
    SET_VERSIONS(state, payload) {
      state.versions = payload || [];
    },
  },
  actions: {
    GetReports: async (context, params) => {
      context.commit("SET_IS_LOADING", {
        key: "reports",
        value: true,
      });

      if (params !== undefined) {
        context.commit("SET_FILTER", {
          status: params?.status,
          type: params?.type,
        });
      }

      const activeFilter = params !== undefined ? params : context.state.filter;

      try {
        const result = await axiosInstance({
          url: `/submission`,
          method: "GET",
          params: {
            page: context.state.table_options.page,
            page_size: context.state.table_options.page_size,
            search: context.state.table_options.search,

            status: activeFilter?.status,
            type: activeFilter?.type && activeFilter.type !== "ALL" ? activeFilter.type : undefined,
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
          DRAFT: result.data.meta.DRAFT || 0,
          POSTED: result.data.meta.POSTED || 0,
          REVISION: result.data.meta.REVISION || 0,
          APPROVED: result.data.meta.APPROVED || 0,
          PUBLISHED: result.data.meta.PUBLISHED || 0,
          REJECTED: result.data.meta.REJECTED || 0,
          ALL: result.data.meta.ALL || 0,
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

    FetchSubmissionVersions: async (context, submission_id) => {
      context.commit("SET_IS_LOADING", {
        key: "versions",
        value: true,
      });
      try {
        const result = await axiosInstance({
          url: `/submission/${submission_id}/versions`,
          method: "GET",
        });
        const list = result.data?.data || [];
        context.commit("SET_VERSIONS", list);
        return list;
      } catch (error) {
        console.error("FetchSubmissionVersions error:", error);
        context.commit("SET_VERSIONS", []);
        return [];
      } finally {
        context.commit("SET_IS_LOADING", {
          key: "versions",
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

        const submitData = buildSubmissionFormData(payload, { isUpdate: false });

        const result = await axiosInstance({
          url: `/submission`,
          method: "POST",
          headers: {
            "Content-Type": "multipart/form-data",
          },
          data: submitData,
        });

        context.dispatch("GetReports");
        if (payload.status === "POSTED") {
          toast.success(result.data.message || "Pengajuan berhasil dikirim", {
            description: "Notifikasi telah dikirim ke verifikator tahap terkait.",
          });
        } else {
          toast.success(result.data.message || "Pengajuan berhasil disimpan sebagai draf");
        }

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

        const existingAttachments = Array.isArray(data.attachments) && data.attachments.length > 0
          ? data.attachments
          : (data.is_attachment && data.filepath_attachment
            ? [{ id: null, is_legacy: true, filename: data.filepath_attachment, filepath: data.filepath_attachment }]
            : []);

        context.state.form = {
          title: data.title,
          type: data.type,
          template_id: data.template_id || null,
          template_values: data.template_values && typeof data.template_values === "object" ? data.template_values : {},
          document_source: docSource,
          editor_content: docHtml,
          filepath: docFilepath,

          is_attachment: Boolean(data.is_attachment || existingAttachments.length > 0),
          filepath_attachment: [],
          existing_attachments: existingAttachments,
          pickup_plan: data.pickup_plan ? moment(data.pickup_plan).format("YYYY-MM-DD") : moment().format("YYYY-MM-DD"),
          list_consider: data.list_consider || [""],
          list_observe: data.list_observe || [""],
          list_decide: data.list_decide || [""],

          groups: data.groups?.map((item) => item.group_id) || [],
          users: data.users?.map((item) => item.user_id) || [],
          units: data.units?.map((item) => item.unit_name) || [],

          status: data.status,
          reject_remarks: data.logs?.find((l) => l.status === "REJECTED" || l.status === "REVISION")?.reject_remarks || "",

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

        const submitData = buildSubmissionFormData(payload, { isUpdate: true });

        const result = await axiosInstance({
          url: `/submission/${submission_id}`,
          method: "PUT",
          headers: {
            "Content-Type": "multipart/form-data",
          },
          data: submitData,
        });

        context.dispatch("GetReports");
        if (payload.status === "POSTED") {
          toast.success(result.data.message || "Pengajuan berhasil dikirim", {
            description: "Notifikasi telah dikirim ke verifikator tahap terkait.",
          });
        } else {
          toast.success(result.data.message || "Pengajuan berhasil diperbarui");
        }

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
        toast.success(result.data.message || "Status pengajuan berhasil diperbarui", {
          description: "Notifikasi telah dikirim ke pihak terkait.",
        });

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

    ReplaceStageVerifier: async (context, { submission_id, stage, verifier_id }) => {
      context.commit("SET_IS_LOADING", {
        key: "form",
        value: true,
      });

      try {
        const result = await axiosInstance({
          url: `/submission/${submission_id}/replace-verifier`,
          method: "PUT",
          data: { stage, verifier_id },
        });

        toast.success(
          result.data?.message || `Verifikator pengganti Tahap ${stage} berhasil ditetapkan`,
          { description: "Notifikasi telah dikirim ke verifikator pengganti." }
        );

        return result.data?.data || true;
      } catch (error) {
        toast.error(error.response?.data?.message || "Gagal menunjuk verifikator pengganti");

        return null;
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
        const publishData = {
          title: payload.title,
          type: payload.type,
          code: payload.code,
          auto_number: Boolean(payload.auto_number),
          date: payload.date,
          users: payload.users || [],
          units: payload.units || [],
          groups: payload.groups || [],
          filepath: Array.isArray(payload.filepath) && payload.filepath.length > 0
            ? payload.filepath[0]
            : (payload.filepath instanceof File ? payload.filepath : (payload.filepath || "")),
        };

        const result = await axiosInstance({
          url: `/submission/publish/${submission_id}`,
          method: "PUT",
          headers: {
            "Content-Type": "multipart/form-data",
          },
          data: publishData,
        });

        context.dispatch("GetReports");
        toast.success(result.data.message || "Dokumen Resmi berhasil diterbitkan (PDF + QR/Barcode)", {
          description: "Notifikasi penerbitan telah dikirim ke pengusul & penerima.",
        });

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
