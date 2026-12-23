import { Request, Response, NextFunction } from "express";
import { ErrorResponse } from "../../utils/api-response";
import {
  AssignVerifiersSchema,
  SubmissionPublishSchema,
  SubmissionSchema,
  SubmissionStatus,
  VerifySubmissionSchema,
} from "./submission.Schema";
import { UploadDocument } from "../../utils/multer";
import { normalizeStoredFilepath } from "../../utils/docx-editor";
import submissionRepository from "./submission.Repository";
import {
  SUBMISSION_STATUS,
  SUBMISSION_STATUSES,
} from "../../constants/submission";

const Upload = UploadDocument.fields([
  { name: "filepath_attachment", maxCount: 10 },
  { name: "attachments", maxCount: 10 },
  { name: "filepath", maxCount: 1 },
]);

function normalizeArrayFields(body: Record<string, any>) {
  for (const arrayField of ["users", "groups", "units"] as const) {
    const val = body[arrayField] ?? body[`${arrayField}[]`];
    if (Array.isArray(val)) {
      body[arrayField] = val;
    } else if (typeof val === "string") {
      try {
        const parsed = JSON.parse(val);
        body[arrayField] = Array.isArray(parsed) ? parsed : val ? [val] : [];
      } catch {
        body[arrayField] = val ? [val] : [];
      }
    }
  }
}

class SubmissionMiddleware {
  async UploadMiddleware(req: Request, res: Response, next: NextFunction) {
    Upload(req, res, async function (err) {
      if (err) return ErrorResponse({ res, error: err });

      const HandleFileUpload = async (
        req: Request,
        fieldName: "filepath" | "filepath_attachment"
      ) => {
        const files = req.files as {
          [fieldName: string]: Express.Multer.File[];
        };

        if (files && files[fieldName] && files[fieldName][0]) {
          req.body[fieldName] = files[fieldName][0].filename;
          return;
        }

        if (typeof req.body[fieldName] === "string" && req.body[fieldName].trim()) {
          req.body[fieldName] = normalizeStoredFilepath(req.body[fieldName]);
          return;
        }

        if (req.params.id) {
          const document = await submissionRepository.FetchById(req.params.id);
          if (document && document[fieldName]) {
            req.body[fieldName] = document[fieldName];
          }
        }
      };

      try {
        const files = (req.files || {}) as {
          [fieldName: string]: Express.Multer.File[];
        };
        const uploadedFiles = new Set<string>();
        for (const list of Object.values(files)) {
          for (const f of list || []) {
            if (f?.filename) uploadedFiles.add(f.filename);
          }
        }
        res.locals.uploadedFiles = uploadedFiles;

        await HandleFileUpload(req, "filepath");
        await HandleFileUpload(req, "filepath_attachment");

        const multiFiles = [
          ...(files.filepath_attachment || []),
          ...(files.attachments || []),
        ];

        if (multiFiles.length > 0) {
          req.body.attachments = multiFiles.map((f) => ({
            filename: f.originalname,
            filepath: f.filename,
          }));
          req.body.filepath_attachment = multiFiles[0].filename;
          req.body.is_attachment = true;
        } else if (typeof req.body.attachments === "string") {
          try {
            req.body.attachments = JSON.parse(req.body.attachments);
          } catch {
            req.body.attachments = [];
          }
        }

        if (typeof req.body.keep_attachment_ids === "string") {
          try {
            req.body.keep_attachment_ids = JSON.parse(req.body.keep_attachment_ids);
          } catch {
            req.body.keep_attachment_ids = undefined;
          }
        }

        next();
      } catch (error) {
        console.log(error);
        return ErrorResponse({ res, error });
      }
    });
  }

  async UploadDraftDocxMiddleware(req: Request, res: Response, next: NextFunction) {
    if (req.is("multipart/form-data")) {
      return UploadDocument.single("file")(req, res, (err) => {
        if (err) return ErrorResponse({ res, error: err });
        next();
      });
    }
    next();
  }

  async SchemaMiddleware(req: Request, res: Response, next: NextFunction) {
    try {
      if (typeof req.body.template_values === "string") {
        try {
          req.body.template_values = JSON.parse(req.body.template_values);
        } catch {
          // keep as is
        }
      }

      normalizeArrayFields(req.body);

      const validate = await SubmissionSchema.parse(req.body);

      if (
        validate.users.length == 0 &&
        validate.groups.length == 0 &&
        validate.units.length == 0
      )
        throw new Error("Users, groups, or units is required.");

      const hasStructuredContent =
        validate.list_consider.some((item) => item.trim() !== "") ||
        validate.list_observe.some((item) => item.trim() !== "") ||
        validate.list_decide.some((item) => item.trim() !== "");
      const hasWordContent =
        Boolean(validate.filepath && validate.filepath.trim() !== "") ||
        Boolean(validate.editor_content && validate.editor_content.replace(/<[^>]*>/g, "").trim() !== "");

      if (validate.status === SubmissionStatus.POSTED && !hasStructuredContent && !hasWordContent) {
        throw new Error("Dokumen Word atau isi surat wajib diisi sebelum diajukan.");
      }

      req.body = validate;
      next();
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async SchemaPublishMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const { id: submission_id } = req.params;
      const submission = await submissionRepository.FetchById(submission_id);
      if (!submission) throw new Error("Submission not found.");

      if (!req.body.filepath && submission.filepath) {
        req.body.filepath = submission.filepath;
      }
      normalizeArrayFields(req.body);

      const validate = await SubmissionPublishSchema.parse(req.body);
      if (
        validate.users.length == 0 &&
        validate.groups.length == 0 &&
        validate.units.length == 0
      )
        throw new Error("Users, groups, or units is required.");

      if (submission.status !== SUBMISSION_STATUS.APPROVED) {
        throw new Error(
          `Pengajuan berstatus ${submission.status}. Hanya pengajuan yang sudah disetujui semua tahap (APPROVED) yang dapat diterbitkan.`
        );
      }

      req.body = validate;
      next();
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async UpdateStatusMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const { status } = req.body;
      if (!status) throw new Error("Status is required.");

      const { id: submission_id } = req.params;
      const submission = await submissionRepository.FetchById(submission_id);
      if (!submission) throw new Error("Submission not found.");

      if (!SUBMISSION_STATUSES.includes(status))
        throw new Error("Invalid status.");

      switch (submission.status) {
        case status:
          throw new Error("Status is the same.");
        case SUBMISSION_STATUS.REJECTED:
          throw new Error("Status already rejected.");
        case SUBMISSION_STATUS.PUBLISHED:
          throw new Error("Status already published.");
      }

      next();
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async CheckId(req: Request, res: Response, next: NextFunction) {
    try {
      const { id: submission_id } = req.params;

      const submission = await submissionRepository.FetchById(submission_id);
      if (!submission) throw new Error("Submission not found.");

      next();
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async SchemaAssignVerifiersMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const user = req.cookies.user;
      const isAuthorized =
        user?.is_admin ||
        user?.staff === "Administrasi" ||
        user?.unit?.toLowerCase().includes("administrasi");

      if (!isAuthorized) {
        throw new Error(
          "Hanya Admin / Urusan Administrasi yang dapat menugaskan verifikator."
        );
      }

      const validate = await AssignVerifiersSchema.parseAsync(req.body);
      req.body = validate;
      next();
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async SchemaVerifyMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    try {
      const validate = await VerifySubmissionSchema.parseAsync(req.body);
      req.body = validate;
      next();
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export default new SubmissionMiddleware();
