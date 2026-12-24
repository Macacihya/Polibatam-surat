import fs from "fs";
import path from "path";
import { Request, Response } from "express";
import { ErrorResponse, Forbidden, NotFound, Ok } from "../../utils/api-response";
import {
  docxToHtml,
  htmlToDocx,
  normalizeStoredFilepath,
  replaceNumberPlaceholders,
  resolvePublicDocxPath,
} from "../../utils/docx-editor";
import templateRepository from "../template/template.Repository";
import { DraftDocumentSchema, ReplaceStageVerifierSchema, SubmissionStatus } from "./submission.Schema";
import submissionRepository from "./submission.Repository";
import { USER_ROLE, isAdminUser, normalizeUserRole } from "../../constants";
import prisma from "../../lib/prisma";

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function toSafePublicRelPath(raw: string): string | null {
  const norm = normalizeStoredFilepath(raw).replace(/\\/g, "/");
  if (
    !norm ||
    norm.includes("\0") ||
    norm.split("/").some((p) => p === ".." || p.startsWith("."))
  ) {
    return null;
  }
  try {
    resolvePublicDocxPath(norm);
    return norm;
  } catch {
    return null;
  }
}

async function isActiveTemplatePath(relPosix: string): Promise<boolean> {
  const base = path.posix.basename(relPosix);
  const candidates = Array.from(
    new Set([relPosix, `/repository/${relPosix}`, ...(!relPosix.includes("/") ? [base] : [])])
  );
  const templates = await prisma.tbm_template.findMany({
    where: {
      is_deleted: false,
      is_active: true,
      OR: [
        { filepath: { in: candidates } },
        { filepath: { endsWith: `/repository/${relPosix}` } },
      ],
    },
    select: { filepath: true },
  });
  return templates.some((t) => normalizeStoredFilepath(t.filepath) === relPosix);
}

async function isFileAllowedForUser({
  rawPath,
  user,
  uploadedFiles,
  existingSubmission,
  allowActiveTemplate = false,
}: {
  rawPath: string;
  user: any;
  uploadedFiles?: Set<string>;
  existingSubmission?: any;
  allowActiveTemplate?: boolean;
}): Promise<boolean> {
  const relPosix = toSafePublicRelPath(rawPath);
  if (!relPosix || !user?.id) return false;

  const base = path.posix.basename(relPosix);
  if (uploadedFiles?.has(relPosix) || uploadedFiles?.has(base)) {
    return true;
  }

  if (existingSubmission) {
    const existingSet = new Set(
      [
        existingSubmission.filepath,
        existingSubmission.filepath_attachment,
        ...(existingSubmission.attachments || []).map((a: any) => a.filepath),
      ]
        .filter(Boolean)
        .map((p: string) => normalizeStoredFilepath(p))
    );
    if (existingSet.has(relPosix)) return true;
  }

  if (
    !relPosix.includes("/") &&
    new RegExp(`^draft-${escapeRegExp(user.id)}-\\d+\\.docx$`).test(base)
  ) {
    return true;
  }

  const candidates = Array.from(
    new Set([relPosix, `/repository/${relPosix}`, ...(!relPosix.includes("/") ? [base] : [])])
  );
  const ownerSub = await prisma.tbl_submission.findFirst({
    where: {
      is_deleted: false,
      OR: [
        { filepath: { in: candidates } },
        { filepath: { endsWith: `/repository/${relPosix}` } },
        { filepath_attachment: { in: candidates } },
        { filepath_attachment: { endsWith: `/repository/${relPosix}` } },
        {
          attachments: {
            some: {
              OR: [
                { filepath: { in: candidates } },
                { filepath: { endsWith: `/repository/${relPosix}` } },
              ],
            },
          },
        },
      ],
    },
    select: { creator_id: true },
  });
  if (ownerSub) {
    return ownerSub.creator_id === user.id;
  }

  if (allowActiveTemplate && (await isActiveTemplatePath(relPosix))) {
    return true;
  }

  return false;
}

async function validateSubmissionBodyFiles({
  body,
  user,
  uploadedFiles,
  existingSubmission,
}: {
  body: any;
  user: any;
  uploadedFiles?: Set<string>;
  existingSubmission?: any;
}): Promise<boolean> {
  if (body.filepath && String(body.filepath).trim()) {
    const ok = await isFileAllowedForUser({
      rawPath: String(body.filepath),
      user,
      uploadedFiles,
      existingSubmission,
      allowActiveTemplate: true,
    });
    if (!ok) return false;
  }
  if (body.filepath_attachment && String(body.filepath_attachment).trim()) {
    const ok = await isFileAllowedForUser({
      rawPath: String(body.filepath_attachment),
      user,
      uploadedFiles,
      existingSubmission,
    });
    if (!ok) return false;
  }
  if (Array.isArray(body.attachments)) {
    for (const att of body.attachments) {
      if (!att?.filepath) continue;
      const ok = await isFileAllowedForUser({
        rawPath: String(att.filepath),
        user,
        uploadedFiles,
        existingSubmission,
      });
      if (!ok) return false;
    }
  }
  return true;
}

async function resolveBaseDocxPath(
  baseFilepath?: string,
  templateId?: string
): Promise<string | undefined> {
  if (baseFilepath) {
    const candidate = resolvePublicDocxPath(baseFilepath);
    if (fs.existsSync(candidate)) return candidate;
  }
  if (templateId) {
    const tpl = await templateRepository.FetchById(templateId);
    const tplPath = resolvePublicDocxPath(tpl.filepath);
    if (fs.existsSync(tplPath)) return tplPath;
  }
  return undefined;
}

class SubmissionController {
  async Get(req: Request, res: Response) {
    try {
      const { status, type } = req.query;
      const { page, page_size, search } = req.query;

      const result = await submissionRepository.Fetch({
        status: status ? String(status) : undefined,
        type: type && String(type) !== "ALL" ? String(type) : undefined,

        search: search ? String(search) : undefined,
        page: page ? Number(page) : 1,
        page_size: page_size ? Number(page_size) : 10,

        user: req.cookies.user,
      });

      return Ok({
        res,
        data: result.data,
        meta: result.meta,
        pagination: result.pagination,
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async GetById(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;
      const access = await submissionRepository.checkUserAccess(
        submission_id,
        req.cookies.user
      );

      if (access.status === "not_found") {
        return NotFound({ res, message: "Pengajuan tidak ditemukan." });
      }
      if (access.status === "forbidden") {
        return Forbidden({
          res,
          message: "Anda tidak memiliki hak akses untuk melihat pengajuan ini.",
        });
      }

      return Ok({
        res,
        data: { ...access.submission, is_tagged: access.isTagged },
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Create(req: Request, res: Response) {
    try {
      const user = req.cookies.user;
      const filesOk = await validateSubmissionBodyFiles({
        body: req.body,
        user,
        uploadedFiles: res.locals?.uploadedFiles,
      });
      if (!filesOk) {
        return Forbidden({
          res,
          message: "Berkas atau lampiran bukan milik Anda dan tidak dapat digunakan.",
        });
      }

      if (req.body.editor_content && !req.body.filepath) {
        const baseDocxPath = await resolveBaseDocxPath(
          undefined,
          req.body.template_id
        );
        req.body.filepath = htmlToDocx({
          html: req.body.editor_content,
          baseDocxPath,
          outputFileName: `draft-${user?.id}-${Date.now()}.docx`,
        });
      }

      const submission = await submissionRepository.Store({
        data: req.body,
        creator: user,
      });

      return Ok({ res, data: submission });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Edit(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;
      const user = req.cookies.user;
      const role = normalizeUserRole(user);

      const existing = await submissionRepository.FetchById(submission_id);
      if (!existing) throw new Error("Pengajuan tidak ditemukan.");

      const isAdminOrTu = role === USER_ROLE.ADMIN || role === USER_ROLE.STAFF_TU;
      if (!isAdminOrTu && existing.creator_id !== user?.id) {
        throw new Error("Anda tidak memiliki izin untuk mengubah pengajuan ini.");
      }
      if (!["DRAFT", "REVISION"].includes(existing.status) && !isAdminOrTu) {
        throw new Error(
          existing.status === "REJECTED"
            ? "Pengajuan yang sudah ditolak permanen tidak dapat diubah."
            : "Pengajuan yang sedang diproses atau sudah disetujui tidak dapat diubah."
        );
      }
      if (
        !["DRAFT", "POSTED"].includes(req.body.status) ||
        (["APPROVED", "PUBLISHED"].includes(existing.status) && !isAdminOrTu)
      ) {
        return Forbidden({
          res,
          message: "Transisi status pengajuan tidak diizinkan.",
        });
      }
      if (
        existing.status === SubmissionStatus.POSTED &&
        req.body.status === SubmissionStatus.DRAFT &&
        !isAdminOrTu
      ) {
        return Forbidden({
          res,
          message: "Pengajuan yang sudah diajukan tidak dapat dikembalikan ke draf.",
        });
      }

      const filesOk = await validateSubmissionBodyFiles({
        body: req.body,
        user,
        uploadedFiles: res.locals?.uploadedFiles,
        existingSubmission: existing,
      });
      if (!filesOk) {
        return Forbidden({
          res,
          message: "Berkas atau lampiran bukan milik Anda dan tidak dapat digunakan.",
        });
      }

      if (req.body.editor_content) {
        const existingNorm = normalizeStoredFilepath(req.body.filepath);
        const baseDocxPath = await resolveBaseDocxPath(
          existingNorm,
          req.body.template_id
        );
        req.body.filepath = htmlToDocx({
          html: req.body.editor_content,
          baseDocxPath,
          outputFileName: `draft-${user?.id}-${Date.now()}.docx`,
        });
      }

      const submission = await submissionRepository.Update({
        submission_id,
        data: req.body,
        modifier: user,
      });

      return Ok({ res, data: submission });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async UpdateStatus(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;
      const { status, reject_remarks } = req.body;
      const user = req.cookies.user;
      const role = normalizeUserRole(user);
      const isAdminOrTu = role === USER_ROLE.ADMIN || role === USER_ROLE.STAFF_TU;

      const existing = await submissionRepository.FetchById(submission_id);
      if (!existing) throw new Error("Pengajuan tidak ditemukan.");

      if (status === "POSTED") {
        if (!isAdminOrTu && existing.creator_id !== user?.id) {
          throw new Error("Anda tidak memiliki izin untuk mengajukan surat ini.");
        }
      } else if (!isAdminOrTu) {
        throw new Error("Hanya Admin atau Staf TU yang berwenang mengubah status pengajuan ini.");
      }

      const submission = await submissionRepository.UpdateStatus({
        submission_id,
        status,
        reject_remarks,
      });

      return Ok({ res, data: submission });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Publish(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;

      const submission = await submissionRepository.Publish({
        submission_id,
        data: req.body,
        creator: req.cookies.user,
      });

      return Ok({ res, data: submission });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Delete(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;
      const user = req.cookies.user;

      const submission = await submissionRepository.FetchById(submission_id);
      if (!submission) throw new Error("Pengajuan tidak ditemukan.");

      if (!isAdminUser(user) && submission.creator_id !== user?.id) {
        throw new Error("Anda tidak memiliki izin untuk menghapus pengajuan ini.");
      }

      if (!["DRAFT", "POSTED", "REVISION", "REJECTED"].includes(submission.status) && !isAdminUser(user)) {
        throw new Error("Pengajuan yang sudah disetujui atau diterbitkan tidak dapat dihapus.");
      }

      await submissionRepository.Destroy(submission_id);

      return Ok({ res, message: "Pengajuan berhasil dihapus." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async AssignVerifiers(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;
      const { verifiers } = req.body;

      const submission = await submissionRepository.AssignVerifiers({
        submission_id,
        verifiers,
        user: req.cookies.user,
      });

      return Ok({
        res,
        data: submission,
        message: "Verifikator berhasil ditugaskan dan notifikasi telah dikirim.",
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async ReplaceStageVerifier(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;
      const parsed = ReplaceStageVerifierSchema.parse(req.body);

      const submission = await submissionRepository.ReplaceStageVerifier({
        submission_id,
        stage: parsed.stage,
        verifier_id: parsed.verifier_id,
        actor: req.cookies.user,
      });

      return Ok({
        res,
        data: submission,
        message: `Verifikator pengganti Tahap ${parsed.stage} berhasil ditetapkan.`,
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async VerifySubmission(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;
      const { action, remarks, stage } = req.body;

      const submission = await submissionRepository.VerifySubmission({
        submission_id,
        action,
        remarks,
        expected_stage: stage,
        user: req.cookies.user,
      });

      return Ok({
        res,
        data: submission,
        message:
          action === "APPROVE"
            ? "Persetujuan verifikasi berhasil disimpan."
            : action === "REVISION"
            ? "Permintaan revisi berhasil dikirim ke pengusul."
            : "Penolakan verifikasi berhasil disimpan.",
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async SaveDraftDocument(req: Request, res: Response) {
    try {
      const user = req.cookies.user;
      if (req.file) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        if (ext !== ".docx") {
          if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
          throw new Error("Hanya berkas berformat .docx yang didukung.");
        }

        const ownedName = `draft-${user?.id}-${Date.now()}.docx`;
        const ownedPath = resolvePublicDocxPath(ownedName);
        fs.renameSync(req.file.path, ownedPath);
        const html = docxToHtml(ownedPath);
        return Ok({
          res,
          data: {
            filepath: ownedName,
            html,
            document_source: "UPLOAD",
          },
          message: "Dokumen Word berhasil dimuat ke editor.",
        });
      }

      const parsed = DraftDocumentSchema.parse(req.body);
      const role = normalizeUserRole(user);
      const isAdminOrTu =
        isAdminUser(user) || role === USER_ROLE.STAFF_TU;

      if (parsed.base_filepath) {
        const baseAllowed = await isFileAllowedForUser({
          rawPath: parsed.base_filepath,
          user,
          allowActiveTemplate: true,
        });
        if (!baseAllowed) {
          return Forbidden({
            res,
            message: "Anda tidak memiliki izin untuk menggunakan berkas dasar tersebut.",
          });
        }
      }

      const existingNorm = normalizeStoredFilepath(parsed.existing_filepath);
      let outputFileName: string | undefined;
      if (existingNorm) {
        const candidateName = path.basename(existingNorm);
        if (candidateName.startsWith("draft-")) {
          const ownerSubmission = await prisma.tbl_submission.findFirst({
            where: {
              is_deleted: false,
              filepath: { endsWith: candidateName },
            },
            select: { creator_id: true },
          });
          if (ownerSubmission) {
            if (!isAdminOrTu && ownerSubmission.creator_id !== user?.id) {
              return Forbidden({
                res,
                message: "Anda tidak memiliki izin untuk menimpa draf milik pengguna lain.",
              });
            }
            outputFileName = candidateName;
          } else if (candidateName.startsWith(`draft-${user?.id}-`)) {
            outputFileName = candidateName;
          } else if (!isAdminOrTu) {
            return Forbidden({
              res,
              message: "Anda tidak memiliki izin untuk menimpa draf milik pengguna lain.",
            });
          }
        } else {
          const existingAllowed = await isFileAllowedForUser({
            rawPath: parsed.existing_filepath!,
            user,
            allowActiveTemplate: true,
          });
          if (!existingAllowed) {
            return Forbidden({
              res,
              message: "Anda tidak memiliki izin untuk menggunakan berkas tersebut.",
            });
          }
        }
      }

      const baseDocxPath = await resolveBaseDocxPath(
        parsed.base_filepath || parsed.existing_filepath,
        parsed.template_id
      );

      const fileName = htmlToDocx({
        html: parsed.html,
        baseDocxPath,
        outputFileName: outputFileName ?? `draft-${user?.id}-${Date.now()}.docx`,
      });

      return Ok({
        res,
        data: {
          filepath: fileName,
          html: parsed.html,
        },
        message: "Draf dokumen Word berhasil disimpan.",
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async GetDocumentContent(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;
      const access = await submissionRepository.checkUserAccess(
        submission_id,
        req.cookies.user
      );

      if (access.status === "not_found") {
        return NotFound({ res, message: "Pengajuan tidak ditemukan." });
      }
      if (access.status === "forbidden") {
        return Forbidden({
          res,
          message: "Anda tidak memiliki hak akses untuk melihat naskah ini.",
        });
      }

      const submission = access.submission;
      let html = submission.editor_content || "";
      const isPdfFile = Boolean(
        submission.filepath && submission.filepath.toLowerCase().endsWith(".pdf")
      );

      if (!html && submission.filepath && !isPdfFile) {
        const docPath = resolvePublicDocxPath(submission.filepath);
        if (fs.existsSync(docPath)) {
          html = docxToHtml(docPath);
        }
      }

      if (!html && !isPdfFile && submission.template?.filepath) {
        const tplPath = resolvePublicDocxPath(submission.template.filepath);
        if (fs.existsSync(tplPath)) {
          html = docxToHtml(tplPath, {
            title: submission.title?.toUpperCase() || "",
          });
        }
      }

      if (html) {
        const publishedDoc = await prisma.tbl_document.findFirst({
          where: { submission_id, is_deleted: false },
          orderBy: { created_at: "desc" },
          select: { code: true },
        });
        if (publishedDoc?.code) {
          html = replaceNumberPlaceholders(html, publishedDoc.code, {
            escapeHtml: true,
          });
        }
      }

      return Ok({
        res,
        data: {
          id: submission.id,
          title: submission.title,
          status: submission.status,
          template_id: submission.template_id,
          document_source: submission.document_source || "TEMPLATE",
          filepath: submission.filepath,
          html: html || "<p></p>",
        },
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async GetVersions(req: Request, res: Response) {
    try {
      const { id: submission_id } = req.params;
      const access = await submissionRepository.checkUserAccess(
        submission_id,
        req.cookies.user
      );

      if (access.status === "not_found") {
        return NotFound({ res, message: "Pengajuan tidak ditemukan." });
      }
      if (access.status === "forbidden") {
        return Forbidden({
          res,
          message: "Anda tidak memiliki hak akses untuk melihat riwayat versi.",
        });
      }

      const versions = await submissionRepository.GetVersions(submission_id);
      return Ok({ res, data: versions });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export default new SubmissionController();
