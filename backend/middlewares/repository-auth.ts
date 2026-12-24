import fs from "fs";
import path from "path";
import { Request, Response } from "express";
import { tbm_user } from "@prisma/client";
import prisma from "../lib/prisma";
import {
  BadRequest,
  ErrorResponse,
  Forbidden,
  NotFound,
} from "../utils/api-response";
import { normalizeStoredFilepath } from "../utils/docx-editor";
import { USER_ROLE, isAdminUser, normalizeUserRole } from "../constants";
import DocumentRepository from "../app/document/document.Repository";
import submissionRepository from "../app/submission/submission.Repository";

const PUBLIC_ROOT = path.resolve(process.cwd(), "public");
const FORCE_DOWNLOAD_EXTS = new Set([
  ".html",
  ".htm",
  ".svg",
  ".xml",
  ".js",
  ".mjs",
]);

function buildPathCandidates(relPosix: string): string[] {
  const clean = relPosix.replace(/^\/+/, "");
  const out = new Set<string>([
    clean,
    `/repository/${clean}`,
  ]);
  if (!clean.includes("/")) {
    out.add(path.posix.basename(clean));
  }
  return Array.from(out);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function safeMatchesPath(stored: string | null | undefined, relPosix: string): boolean {
  if (!stored) return false;
  return normalizeStoredFilepath(stored) === relPosix;
}

export async function canAccessRepositoryFile(
  relPosix: string,
  user: tbm_user
): Promise<boolean> {
  if (!user?.id) return false;

  const role = normalizeUserRole(user);
  const candidates = buildPathCandidates(relPosix);
  const basename = path.posix.basename(relPosix);

  // 1. Unsaved draft file owned by this user: draft-<user.id>-<ts>.docx
  if (
    !relPosix.includes("/") &&
    new RegExp(`^draft-${escapeRegExp(user.id)}-\\d+\\.docx$`).test(basename)
  ) {
    return true;
  }

  // Hide other users' draft files (unsaved draft-<other>-<ts>.docx or DRAFT-only submissions) even from Admin
  if (isAdminUser(user)) {
    const subsForFile = await prisma.tbl_submission.findMany({
      where: {
        is_deleted: false,
        OR: [
          { filepath: { in: candidates } },
          { filepath: { endsWith: `/repository/${relPosix}` } },
          { filepath_attachment: { in: candidates } },
          { filepath_attachment: { endsWith: `/repository/${relPosix}` } },
        ],
      },
      select: { creator_id: true, status: true, filepath: true, filepath_attachment: true },
    });
    const matchedSubs = subsForFile.filter(
      (s) =>
        safeMatchesPath(s.filepath, relPosix) ||
        safeMatchesPath(s.filepath_attachment, relPosix)
    );
    if (matchedSubs.length > 0) {
      const onlyOthersDraft = matchedSubs.every(
        (s) => s.status === "DRAFT" && s.creator_id !== user.id
      );
      if (onlyOthersDraft) return false;
      return true;
    }
    const attsForFile = await prisma.tbl_submission_attachment.findMany({
      where: {
        OR: [
          { filepath: { in: candidates } },
          { filepath: { endsWith: `/repository/${relPosix}` } },
        ],
      },
      select: {
        filepath: true,
        submission: { select: { creator_id: true, status: true, is_deleted: true } },
      },
    });
    const matchedAtts = attsForFile.filter(
      (a) => safeMatchesPath(a.filepath, relPosix) && !a.submission?.is_deleted
    );
    if (matchedAtts.length > 0) {
      const onlyOthersDraftAtt = matchedAtts.every(
        (a) => a.submission.status === "DRAFT" && a.submission.creator_id !== user.id
      );
      if (onlyOthersDraftAtt) return false;
      return true;
    }
    const versionsForFile = await prisma.tbl_document_version.findMany({
      where: {
        OR: [
          { filepath: { in: candidates } },
          { filepath: { endsWith: `/repository/${relPosix}` } },
        ],
      },
      select: {
        filepath: true,
        submission: { select: { creator_id: true, status: true, is_deleted: true } },
      },
    });
    const matchedVersions = versionsForFile.filter(
      (v) => safeMatchesPath(v.filepath, relPosix) && !v.submission?.is_deleted
    );
    if (matchedVersions.length > 0) {
      const onlyOthersDraftVer = matchedVersions.every(
        (v) => v.submission.status === "DRAFT" && v.submission.creator_id !== user.id
      );
      if (onlyOthersDraftVer) return false;
      return true;
    }
    if (!relPosix.includes("/") && /^draft-.+-\d+\.docx$/.test(basename)) {
      return false;
    }
    return true;
  }

  // 2. Document archive files (filepath / pdf_filepath)
  const docs = await prisma.tbl_document.findMany({
    where: {
      is_deleted: false,
      OR: [
        { filepath: { in: candidates } },
        { filepath: { endsWith: `/repository/${relPosix}` } },
        { pdf_filepath: { in: candidates } },
        { pdf_filepath: { endsWith: `/repository/${relPosix}` } },
      ],
    },
    include: {
      users: { select: { user_id: true } },
      groups: {
        select: {
          group: { select: { users: { select: { user_id: true } } } },
        },
      },
      units: { select: { unit_name: true } },
    },
  });
  for (const doc of docs) {
    if (
      (safeMatchesPath(doc.filepath, relPosix) ||
        safeMatchesPath(doc.pdf_filepath, relPosix)) &&
      (await DocumentRepository.canAccessDocument(doc, user))
    ) {
      return true;
    }
  }

  // 3. Submission files (filepath / filepath_attachment)
  const subs = await prisma.tbl_submission.findMany({
    where: {
      is_deleted: false,
      OR: [
        { filepath: { in: candidates } },
        { filepath: { endsWith: `/repository/${relPosix}` } },
        { filepath_attachment: { in: candidates } },
        { filepath_attachment: { endsWith: `/repository/${relPosix}` } },
      ],
    },
    select: { id: true, filepath: true, filepath_attachment: true },
  });
  for (const sub of subs) {
    if (
      safeMatchesPath(sub.filepath, relPosix) ||
      safeMatchesPath(sub.filepath_attachment, relPosix)
    ) {
      const access = await submissionRepository.checkUserAccess(sub.id, user);
      if (access.status === "ok") return true;
    }
  }

  // 4. Submission attachments (multi-attachment)
  const atts = await prisma.tbl_submission_attachment.findMany({
    where: {
      OR: [
        { filepath: { in: candidates } },
        { filepath: { endsWith: `/repository/${relPosix}` } },
      ],
    },
    select: { submission_id: true, filepath: true },
  });
  for (const att of atts) {
    if (safeMatchesPath(att.filepath, relPosix)) {
      const access = await submissionRepository.checkUserAccess(att.submission_id, user);
      if (access.status === "ok") return true;
    }
  }

  // 5. Document version history files
  const versions = await prisma.tbl_document_version.findMany({
    where: {
      OR: [
        { filepath: { in: candidates } },
        { filepath: { endsWith: `/repository/${relPosix}` } },
      ],
    },
    select: { submission_id: true, filepath: true },
  });
  for (const ver of versions) {
    if (safeMatchesPath(ver.filepath, relPosix)) {
      const access = await submissionRepository.checkUserAccess(ver.submission_id, user);
      if (access.status === "ok") return true;
    }
  }

  // 6. Active templates (readable by any authenticated user)
  const templates = await prisma.tbm_template.findMany({
    where: {
      is_deleted: false,
      OR: [
        { filepath: { in: candidates } },
        { filepath: { endsWith: `/repository/${relPosix}` } },
      ],
    },
    select: { filepath: true },
  });
  if (templates.some((t) => safeMatchesPath(t.filepath, relPosix))) {
    return true;
  }

  // 7. User TTE files (owner, Staff TU, Pimpinan, or viewer of a signed document referencing it)
  const tteOwners = await prisma.tbm_user.findMany({
    where: {
      is_deleted: false,
      OR: [
        { tte_link: { in: candidates } },
        { tte_link: { endsWith: `/repository/${relPosix}` } },
      ],
    },
    select: { id: true, tte_link: true },
  });
  for (const owner of tteOwners) {
    if (!safeMatchesPath(owner.tte_link, relPosix)) continue;
    if (
      owner.id === user.id ||
      role === USER_ROLE.STAFF_TU ||
      role === USER_ROLE.PIMPINAN
    ) {
      return true;
    }
    const signedDocs = await prisma.tbl_document.findMany({
      where: {
        is_deleted: false,
        OR: [
          { creator_id: owner.id },
          { barcode_payload: { contains: basename } },
        ],
      },
      include: {
        users: { select: { user_id: true } },
        groups: {
          select: {
            group: { select: { users: { select: { user_id: true } } } },
          },
        },
        units: { select: { unit_name: true } },
      },
    });
    for (const sDoc of signedDocs) {
      if (await DocumentRepository.canAccessDocument(sDoc, user)) {
        return true;
      }
    }
  }

  // 8. QR barcode images: barcodes/qr-<docOrSubId>.png
  const qrMatch = relPosix.match(/^barcodes\/qr-([^/]+)\.png$/i);
  if (qrMatch) {
    const targetId = qrMatch[1];
    const docAccess = await DocumentRepository.fetchAuthorizedById(targetId, user);
    if (docAccess.status === "ok") return true;
    const subAccess = await submissionRepository.checkUserAccess(targetId, user);
    if (subAccess.status === "ok") return true;
  }

  // 9. Active regulations (readable by any authenticated user)
  const regulations = await prisma.tbm_regulation.findMany({
    where: {
      is_deleted: false,
      OR: [
        { filepath: { in: candidates } },
        { filepath: { endsWith: `/repository/${relPosix}` } },
      ],
    },
    select: { filepath: true },
  });
  if (regulations.some((r) => safeMatchesPath(r.filepath, relPosix))) {
    return true;
  }

  // Default DENY for any unowned / unauthorized file
  return false;
}

export async function serveAuthorizedRepositoryFile(req: Request, res: Response) {
  try {
    const rawPath = decodeURIComponent(req.path || "").replace(/\\/g, "/");
    const relPosix = rawPath.replace(/^\/+/, "");

    if (!relPosix || relPosix.includes("\0") || relPosix.split("/").some((p) => p === "..")) {
      return BadRequest({ res, message: "Path berkas tidak valid." });
    }
    if (relPosix.split("/").some((p) => p.startsWith("."))) {
      return Forbidden({ res, message: "Akses berkas ditolak." });
    }

    const targetPath = path.resolve(PUBLIC_ROOT, relPosix.split("/").join(path.sep));
    if (!targetPath.startsWith(PUBLIC_ROOT + path.sep)) {
      return BadRequest({ res, message: "Path berkas tidak valid." });
    }

    if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
      return NotFound({ res, message: "Berkas tidak ditemukan." });
    }

    const allowed = await canAccessRepositoryFile(relPosix, req.cookies.user);
    if (!allowed) {
      return Forbidden({
        res,
        message: "Anda tidak memiliki hak akses untuk membuka berkas ini.",
      });
    }

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    const ext = path.extname(targetPath).toLowerCase();
    if (FORCE_DOWNLOAD_EXTS.has(ext)) {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${path.basename(targetPath)}"`
      );
    }

    return res.status(200).sendFile(targetPath);
  } catch (error) {
    return ErrorResponse({ res, error });
  }
}
