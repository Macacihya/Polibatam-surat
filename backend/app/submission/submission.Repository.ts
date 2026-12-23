import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";
import {
  SubmissionPublishSchema,
  SubmissionSchema,
  SubmissionStatus,
} from "./submission.Schema";
import { tbm_user } from "@prisma/client";
import documentRepository from "../document/document.Repository";
import numberingRepository from "../numbering/numbering.Repository";
import verificationRepository from "../verification/verification.Repository";
import moment from "moment";
import { DocxTemplateService } from "../../utils/docxtemplater";
import { NUM_ALPHABET, USER_ROLE, isAdminUser, normalizeUserRole } from "../../constants";
import { notifyUsersByEmail } from "../../utils/mailer";
import { generateDocumentBarcode } from "../../utils/barcode";
import { generateOfficialPdf } from "../../utils/pdf-generator";
import { replaceNumberPlaceholders } from "../../utils/docx-editor";

type PendingEmail = {
  userIds: string[];
  subject: string;
  message: string;
  link?: string;
};

class SubmissionRepository {
  private assertAllStagesApproved(submission: {
    status: string;
    total_stages?: number | null;
    verifications?: { status: string; stage: number }[];
  }) {
    const verifications = submission.verifications || [];
    const required = Math.max(1, Number(submission.total_stages) || verifications.length || 1);
    const allApproved =
      verifications.length >= required &&
      verifications.every((v) => v.status === "APPROVED");
    if (!allApproved) {
      throw new Error(
        "Seluruh tahap verifikasi wajib berstatus APPROVED sebelum disetujui atau diterbitkan."
      );
    }
  }

  private dispatchPendingEmails(emails: PendingEmail[]) {
    if (!emails.length) return;
    void Promise.allSettled(
      emails.map((e) => notifyUsersByEmail(e))
    ).catch(() => {});
  }

  private async recordDocumentVersion(
    tx: Prisma.TransactionClient,
    {
      submissionId,
      filepath,
      editorContent,
      status,
      creatorId,
      isActive = false,
      notes,
    }: {
      submissionId: string;
      filepath?: string | null;
      editorContent?: string | null;
      status: string;
      creatorId?: string | null;
      isActive?: boolean;
      notes?: string;
    }
  ) {
    if (!filepath && !editorContent && !isActive) return null;

    const latest = await tx.tbl_document_version.findFirst({
      where: { submission_id: submissionId },
      orderBy: { version_number: "desc" },
    });

    if (
      latest &&
      !isActive &&
      (latest.filepath || "") === (filepath || "") &&
      (latest.editor_content || "") === (editorContent || "") &&
      latest.status === status
    ) {
      return latest;
    }

    if (isActive) {
      await tx.tbl_document_version.updateMany({
        where: { submission_id: submissionId, is_active: true },
        data: { is_active: false },
      });
    }

    const nextVersion = (latest?.version_number || 0) + 1;
    return await tx.tbl_document_version.create({
      data: {
        submission_id: submissionId,
        version_number: nextVersion,
        filepath: filepath || null,
        editor_content: editorContent || null,
        status,
        notes: notes || null,
        is_active: isActive,
        creator_id: creatorId || null,
      },
    });
  }

  async GetVersions(submission_id: string) {
    return await prisma.tbl_document_version.findMany({
      where: { submission_id },
      orderBy: { version_number: "desc" },
      include: { creator: true },
    });
  }

  private async notifyStageVerifiers(
    tx: Prisma.TransactionClient,
    {
      stage,
      submissionId,
      title,
      message,
      extraUserIds = [],
      excludeUserIds = [],
      pendingEmails,
    }: {
      stage: number;
      submissionId: string;
      title: string;
      message: string;
      extraUserIds?: (string | null | undefined)[];
      excludeUserIds?: (string | null | undefined)[];
      pendingEmails?: PendingEmail[];
    }
  ) {
    const stageVerifiers = await tx.tbm_verification_stage_verifier.findMany({
      where: { stage_id: stage },
      select: { user_id: true },
    });

    const excluded = new Set(
      excludeUserIds.filter((id): id is string => Boolean(id))
    );
    const targets = Array.from(
      new Set([
        ...extraUserIds.filter((id): id is string => Boolean(id)),
        ...stageVerifiers.map((v) => v.user_id),
      ])
    ).filter((id) => !excluded.has(id));

    if (targets.length === 0) return;

    const link = `/submission/${submissionId}`;
    await tx.tbl_notification.createMany({
      data: targets.map((user_id) => ({
        user_id,
        title,
        message,
        link,
      })),
    });

    if (pendingEmails) {
      pendingEmails.push({
        userIds: targets,
        subject: title,
        message,
        link,
      });
    }
  }

  private async notifyAdminsForReplacement(
    tx: Prisma.TransactionClient,
    {
      submissionId,
      title,
      stage,
      stageName,
      creatorName,
      pendingEmails,
    }: {
      submissionId: string;
      title: string;
      stage: number;
      stageName: string;
      creatorName?: string | null;
      pendingEmails?: PendingEmail[];
    }
  ) {
    const admins = await tx.tbm_user.findMany({
      where: {
        is_deleted: false,
        is_active: true,
        OR: [{ is_admin: true }, { role: USER_ROLE.ADMIN }],
      },
      select: { id: true },
    });
    const adminIds = admins.map((a) => a.id);
    if (adminIds.length === 0) return;

    const notifTitle = `Perlu Verifikator Pengganti (${stageName})`;
    const notifMessage = `Pengusul ${creatorName || "pegawai"} terdaftar sebagai verifikator ${stageName} (Tahap ${stage}) pada "${title}". Silakan pilih verifikator pengganti.`;

    await tx.tbl_notification.createMany({
      data: adminIds.map((userId) => ({
        user_id: userId,
        title: notifTitle,
        message: notifMessage,
        link: `/submission/${submissionId}`,
      })),
    });

    if (pendingEmails) {
      pendingEmails.push({
        userIds: adminIds,
        subject: notifTitle,
        message: notifMessage,
        link: `/submission/${submissionId}`,
      });
    }
  }

  private async initializeVerificationStages(
    tx: Prisma.TransactionClient,
    submission: { id: string; title: string; creator_id: string | null },
    pendingEmails?: PendingEmail[]
  ) {
    const existingVerifications = await tx.tbl_submission_verification.count({
      where: { submission_id: submission.id },
    });
    if (existingVerifications > 0) return;

    const creator = submission.creator_id
      ? await tx.tbm_user.findUnique({ where: { id: submission.creator_id } })
      : null;

    let stage1VerifierId: string | null = null;
    if (creator?.unit) {
      const unit = await tx.tbm_unit.findFirst({
        where: { name: creator.unit, is_deleted: false },
      });
      if (unit?.leader_id && unit.leader_id !== creator.id) {
        stage1VerifierId = unit.leader_id;
      }
    }

    const stages = await tx.tbm_verification_stage.findMany({
      orderBy: { id: "asc" },
      include: { verifiers: { include: { user: true } } },
    });

    const stage1Config = stages.find((s) => s.id === 1);
    const stage2Config = stages.find((s) => s.id === 2);
    const stage3Config = stages.find((s) => s.id === 3);

    const pickNonCreator = (
      verifiers?: { user_id: string; user?: tbm_user | null }[]
    ): string | undefined =>
      verifiers?.find(
        (v) =>
          v.user_id !== creator?.id &&
          v.user &&
          !v.user.is_deleted &&
          v.user.is_active !== false
      )?.user_id;

    // Cek tiap tahap secara ketat: hanya ambil kandidat non-pengusul yang memang terdaftar di tahap tersebut.
    // Jika pengusul adalah satu-satunya verifikator di tahap tersebut, tandai NEEDS_REPLACEMENT agar Admin memilih penggantinya secara manual.
    if (!stage1VerifierId && stage1Config?.verifiers.length) {
      stage1VerifierId = pickNonCreator(stage1Config.verifiers) || null;
    }
    const stage1NeedsReplacement = !stage1VerifierId;

    let stage2VerifierId: string | null =
      pickNonCreator(stage2Config?.verifiers) || null;
    const stage2NeedsReplacement = !stage2VerifierId;

    let stage3VerifierId: string | null =
      pickNonCreator(stage3Config?.verifiers) || null;
    const stage3NeedsReplacement = !stage3VerifierId;

    // Kolom verifier_id (non-null FK) tetap diisi FK valid bila status NEEDS_REPLACEMENT;
    // pengusul tetap tidak dapat memverifikasi dan tahap terkunci hingga Admin menunjuk pengganti.
    let fallbackFkUserId = creator?.id || null;
    if (!fallbackFkUserId) {
      const anyAdmin = await tx.tbm_user.findFirst({
        where: { is_deleted: false },
      });
      fallbackFkUserId = anyAdmin?.id || "admin";
    }

    const stage1Name = stage1Config?.name || "Verifikasi Kepala Unit";
    const stage2Name = stage2Config?.name || "Verifikasi Wakil Direktur";
    const stage3Name = stage3Config?.name || "Pengesahan Direktur";

    await tx.tbl_submission_verification.createMany({
      data: [
        {
          submission_id: submission.id,
          stage: 1,
          stage_name: stage1Name,
          verifier_id: stage1VerifierId || fallbackFkUserId,
          status: stage1NeedsReplacement ? "NEEDS_REPLACEMENT" : "PENDING",
          remarks: stage1NeedsReplacement
            ? "Menunggu Admin menunjuk verifikator pengganti"
            : null,
        },
        {
          submission_id: submission.id,
          stage: 2,
          stage_name: stage2Name,
          verifier_id: stage2VerifierId || fallbackFkUserId,
          status: stage2NeedsReplacement ? "NEEDS_REPLACEMENT" : "PENDING",
          remarks: stage2NeedsReplacement
            ? "Menunggu Admin menunjuk verifikator pengganti"
            : null,
        },
        {
          submission_id: submission.id,
          stage: 3,
          stage_name: stage3Name,
          verifier_id: stage3VerifierId || fallbackFkUserId,
          status: stage3NeedsReplacement ? "NEEDS_REPLACEMENT" : "PENDING",
          remarks: stage3NeedsReplacement
            ? "Menunggu Admin menunjuk verifikator pengganti"
            : null,
        },
      ],
    });

    if (stage1NeedsReplacement) {
      await this.notifyAdminsForReplacement(tx, {
        submissionId: submission.id,
        title: submission.title,
        stage: 1,
        stageName: stage1Name,
        creatorName: creator?.nama,
        pendingEmails,
      });
    } else {
      await this.notifyStageVerifiers(tx, {
        stage: 1,
        submissionId: submission.id,
        title: `Tugas ${stage1Name} (Tahap 1)`,
        message: `Pengajuan "${submission.title}" menunggu peninjauan dan verifikasi Anda.`,
        extraUserIds: [stage1VerifierId],
        excludeUserIds: [submission.creator_id],
        pendingEmails,
      });
    }

    if (stage2NeedsReplacement) {
      await this.notifyAdminsForReplacement(tx, {
        submissionId: submission.id,
        title: submission.title,
        stage: 2,
        stageName: stage2Name,
        creatorName: creator?.nama,
        pendingEmails,
      });
    }
    if (stage3NeedsReplacement) {
      await this.notifyAdminsForReplacement(tx, {
        submissionId: submission.id,
        title: submission.title,
        stage: 3,
        stageName: stage3Name,
        creatorName: creator?.nama,
        pendingEmails,
      });
    }
  }
  async Fetch({
    status,
    type,
    page = 1,
    page_size = 10,
    search,
    user,
  }: {
    status?: string;
    type?: string;
    page?: number;
    page_size?: number;
    search?: string;
    user: tbm_user;
  }) {
    const stageConfigs = await verificationRepository.GetStages();

    return await prisma.$transaction(async (tx) => {
      // Base constraints
      const baseFilter: Prisma.tbl_submissionWhereInput = {
        ...(type && type !== "ALL" && { type }),
        is_deleted: false,
      };
      const baseWhere: Prisma.tbl_submissionWhereInput = {
        ...baseFilter,
        ...(status && { status }),
      };

      // Optional search
      const searchOR: Prisma.tbl_submissionWhereInput[] | undefined = search
        ? [
            { title: { contains: search, mode: "insensitive" } },
            { remarks: { contains: search, mode: "insensitive" } },
          ]
        : undefined;

      // Admins: hide other users' DRAFT submissions
      if (isAdminUser(user)) {
        const adminDraftFilter: Prisma.tbl_submissionWhereInput = {
          OR: [
            { status: { not: SubmissionStatus.DRAFT } },
            { creator_id: user.id },
          ],
        };
        const where: Prisma.tbl_submissionWhereInput = {
          ...baseWhere,
          AND: [adminDraftFilter, ...(searchOR ? [{ OR: searchOR }] : [])],
        };
        const metaWhere: Prisma.tbl_submissionWhereInput = {
          ...baseFilter,
          AND: [adminDraftFilter, ...(searchOR ? [{ OR: searchOR }] : [])],
        };

        const [results, count, meta] = await Promise.all([
          tx.tbl_submission.findMany({
            where,
            include: {
              creator: true,
              attachments: { orderBy: { created_at: "asc" } },
              verifications: {
                include: { verifier: true },
                orderBy: { stage: "asc" },
              },
            },
            skip: (page - 1) * page_size,
            take: page_size,
            orderBy: { created_at: "desc" },
          }),
          tx.tbl_submission.count({ where }),
          this.buildMeta(tx, metaWhere),
        ]);

        return this.buildResponse(results, count, page, page_size, meta, stageConfigs);
      }

      // Non-admins: creator, assigned verifier, or tagged user/group/unit (non-draft)
      const taggedOR: Prisma.tbl_submissionWhereInput[] = [
        { users: { some: { user_id: user.id } } },
        {
          groups: {
            some: {
              group: {
                users: { some: { user_id: user.id } },
              },
            },
          },
        },
      ];
      if (user.unit && user.unit.trim() !== "") {
        taggedOR.push({ units: { some: { unit_name: user.unit } } });
      }

      const accessOR: Prisma.tbl_submissionWhereInput[] = [
        { creator_id: user.id },
        {
          AND: [
            { status: { not: SubmissionStatus.DRAFT } },
            { verifications: { some: { verifier_id: user.id } } },
          ],
        },
        {
          AND: [
            { status: { not: SubmissionStatus.DRAFT } },
            { OR: taggedOR },
          ],
        },
      ];

      const where: Prisma.tbl_submissionWhereInput = {
        ...baseWhere,
        AND: [
          { OR: accessOR }, // enforce access
          ...(searchOR ? [{ OR: searchOR }] : []), // optional search
        ],
      };
      const metaWhere: Prisma.tbl_submissionWhereInput = {
        ...baseFilter,
        AND: [
          { OR: accessOR },
          ...(searchOR ? [{ OR: searchOR }] : []),
        ],
      };

      const [results, count, meta] = await Promise.all([
        tx.tbl_submission.findMany({
          where,
          include: {
            creator: true,
            attachments: { orderBy: { created_at: "asc" } },
            verifications: {
              include: { verifier: true },
              orderBy: { stage: "asc" },
            },
          },
          skip: (page - 1) * page_size,
          take: page_size,
          orderBy: { created_at: "desc" },
        }),
        tx.tbl_submission.count({ where }),
        this.buildMeta(tx, metaWhere),
      ]);

      return this.buildResponse(results, count, page, page_size, meta, stageConfigs);
    });
  }

  // --- helpers ---

  buildResponse(
    results: any[],
    count: number,
    page: number,
    page_size: number,
    meta: any,
    stageConfigs: { stage: number; name: string; is_by_unit?: boolean; verifiers: any[] }[] = []
  ) {
    const enriched = results.map((r) => ({
      ...r,
      verification_steps: verificationRepository.buildTrackingSteps(
        r,
        stageConfigs
      ),
    }));

    return {
      data: enriched,
      meta,
      pagination: {
        page,
        page_size,
        total_items: count,
        total_pages: Math.ceil(count / page_size),
      },
    };
  }

  /** Meta counts that reuse the SAME scoped `where` without widening access. */
  async buildMeta(
    tx: Prisma.TransactionClient,
    scopedWhere: Prisma.tbl_submissionWhereInput
  ) {
    const countAll = await tx.tbl_submission.count({ where: scopedWhere });

    // Inject a status filter via AND to avoid conflicts with existing top-level status.
    const withStatus = (s: string): Prisma.tbl_submissionWhereInput => ({
      ...scopedWhere,
      AND: [
        ...(Array.isArray(scopedWhere.AND)
          ? scopedWhere.AND
          : scopedWhere.AND
          ? [scopedWhere.AND]
          : []),
        { status: s },
      ],
    });

    const [draft, posted, revision, approved, published, rejected] = await Promise.all([
      tx.tbl_submission.count({ where: withStatus(SubmissionStatus.DRAFT) }),
      tx.tbl_submission.count({ where: withStatus(SubmissionStatus.POSTED) }),
      tx.tbl_submission.count({ where: withStatus(SubmissionStatus.REVISION) }),
      tx.tbl_submission.count({ where: withStatus(SubmissionStatus.APPROVED) }),
      tx.tbl_submission.count({
        where: withStatus(SubmissionStatus.PUBLISHED),
      }),
      tx.tbl_submission.count({ where: withStatus(SubmissionStatus.REJECTED) }),
    ]);

    return {
      DRAFT: draft,
      POSTED: posted,
      REVISION: revision,
      APPROVED: approved,
      PUBLISHED: published,
      REJECTED: rejected,
      ALL: countAll,
    };
  }

  async FetchById(submission_id: string) {
    return await prisma.tbl_submission.findFirst({
      where: { id: submission_id, is_deleted: false },
      include: {
        users: {
          include: {
            user: true,
          },
        },
        groups: {
          include: {
            group: true,
          },
        },
        units: {
          include: {
            unit: true,
          },
        },
        logs: {
          orderBy: { created_at: "desc" },
          include: {
            creator: true,
          },
        },
        verifications: {
          orderBy: { stage: "asc" },
          include: {
            verifier: true,
          },
        },
        attachments: { orderBy: { created_at: "asc" } },
        versions: {
          orderBy: { version_number: "desc" },
          include: { creator: true },
        },
        template: true,
        creator: true,
        modifier: true,
      },
    });
  }

  async checkUserAccess(submission_id: string, user: tbm_user) {
    const submission = await this.FetchById(submission_id);
    if (!submission) {
      return { status: "not_found" as const, submission: null, isTagged: false };
    }

    const isCreator = submission.creator_id === user?.id;
    // DRAFT milik orang lain selalu tersembunyi untuk semua peran
    if (submission.status === SubmissionStatus.DRAFT) {
      return {
        status: isCreator ? ("ok" as const) : ("forbidden" as const),
        submission,
        isTagged: false,
      };
    }

    const role = normalizeUserRole(user);
    const isAdminOrTuOrPimpinan = (
      [USER_ROLE.ADMIN, USER_ROLE.STAFF_TU, USER_ROLE.PIMPINAN] as string[]
    ).includes(role);
    const isAssignedVerifier = submission.verifications?.some(
      (v: any) => v.verifier_id === user?.id || v.verifier?.nip === user?.nip
    );

    let isTagged = false;
    if (user?.id) {
      const directUser = submission.users?.some((u: any) => u.user_id === user.id);
      const directUnit =
        Boolean(user.unit?.trim()) &&
        submission.units?.some((u: any) => u.unit_name === user.unit);
      let viaGroup = false;
      const groupIds = (submission.groups || []).map((g: any) => g.group_id);
      if (!directUser && !directUnit && groupIds.length > 0) {
        const membership = await prisma.tbm_group_user.findFirst({
          where: { user_id: user.id, group_id: { in: groupIds } },
        });
        viaGroup = Boolean(membership);
      }
      isTagged = Boolean(directUser || directUnit || viaGroup);
    }

    const allowed =
      isAdminOrTuOrPimpinan ||
      isCreator ||
      isAssignedVerifier ||
      isTagged;

    return {
      status: allowed ? ("ok" as const) : ("forbidden" as const),
      submission,
      isTagged,
    };
  }

  async Store({
    data,
    creator,
  }: {
    data: SubmissionSchema;
    creator: tbm_user;
  }) {
    const pendingEmails: PendingEmail[] = [];
    const result = await prisma.$transaction(async (tx) => {
      const {
        groups,
        users,
        units,
        attachments = [],
        keep_attachment_ids: _omitKeep,
        ...payload
      } = data;

      const normalizedAttachments =
        attachments.length > 0
          ? attachments
          : payload.filepath_attachment
          ? [
              {
                filename: payload.filepath_attachment,
                filepath: payload.filepath_attachment,
              },
            ]
          : [];

      const now = new Date();
      const submission = await tx.tbl_submission.create({
        data: {
          ...payload,
          drafted_at:
            payload.status === SubmissionStatus.DRAFT ? now : null,
          submitted_at:
            payload.status === SubmissionStatus.POSTED ? now : null,
          is_attachment: normalizedAttachments.length > 0 || payload.is_attachment,
          filepath_attachment:
            normalizedAttachments[0]?.filepath || payload.filepath_attachment || "",
          creator_id: creator.id,
        },
      });

      if (normalizedAttachments.length > 0) {
        await tx.tbl_submission_attachment.createMany({
          data: normalizedAttachments.map((att) => ({
            submission_id: submission.id,
            filename: att.filename || att.filepath,
            filepath: att.filepath,
          })),
        });
      }

      if (users.length > 0) {
        await tx.tbl_submission_user.createMany({
          data: users.map((user) => ({
            user_id: user,
            submission_id: submission.id,
          })),
        });
      }

      if (groups.length > 0) {
        await tx.tbl_submission_group.createMany({
          data: groups.map((group) => ({
            group_id: group,
            submission_id: submission.id,
          })),
        });
      }

      if (units.length > 0) {
        await tx.tbl_submission_unit.createMany({
          data: units.map((unit) => ({
            unit_name: unit,
            submission_id: submission.id,
          })),
        });
      }

      if (submission.status === SubmissionStatus.POSTED) {
        await this.initializeVerificationStages(tx, submission, pendingEmails);
      }

      await this.recordDocumentVersion(tx, {
        submissionId: submission.id,
        filepath: submission.filepath,
        editorContent: submission.editor_content,
        status: submission.status,
        creatorId: creator.id,
        isActive: false,
        notes:
          submission.status === SubmissionStatus.DRAFT
            ? "Simpan draft awal"
            : "Pengajuan awal",
      });

      await tx.tbl_submission_log.create({
        data: {
          creator_id: creator.id,
          submission_id: submission.id,

          status: submission.status,
          remarks: `${creator.nama} mengajukan surat keputusan ${submission.title}`,
        },
      });

      return submission;
    });
    this.dispatchPendingEmails(pendingEmails);
    return result;
  }

  async Update({
    submission_id,
    data,
    modifier,
  }: {
    submission_id: string;
    data: SubmissionSchema;
    modifier: tbm_user;
  }) {
    const pendingEmails: PendingEmail[] = [];
    const result = await prisma.$transaction(async (tx) => {
      const {
        groups,
        users,
        units,
        attachments = [],
        keep_attachment_ids,
        ...payload
      } = data;

      const existingSubmission = await tx.tbl_submission.findUnique({
        where: { id: submission_id },
      });

      if (Array.isArray(keep_attachment_ids)) {
        await tx.tbl_submission_attachment.deleteMany({
          where: {
            submission_id,
            ...(keep_attachment_ids.length > 0 && {
              id: { notIn: keep_attachment_ids },
            }),
          },
        });
      }

      if (attachments.length > 0) {
        await tx.tbl_submission_attachment.createMany({
          data: attachments.map((att) => ({
            submission_id,
            filename: att.filename || att.filepath,
            filepath: att.filepath,
          })),
        });
      }

      const activeAttachments = await tx.tbl_submission_attachment.findMany({
        where: { submission_id },
        orderBy: { created_at: "asc" },
      });

      const now = new Date();
      const submission = await tx.tbl_submission.update({
        where: { id: submission_id },
        data: {
          ...payload,
          ...(payload.status === SubmissionStatus.DRAFT &&
            !existingSubmission?.drafted_at && { drafted_at: now }),
          ...(payload.status === SubmissionStatus.POSTED && {
            submitted_at: now,
          }),
          is_attachment:
            activeAttachments.length > 0 ||
            (!Array.isArray(keep_attachment_ids) && Boolean(payload.is_attachment)),
          filepath_attachment:
            activeAttachments.length > 0
              ? activeAttachments[0].filepath
              : Array.isArray(keep_attachment_ids)
              ? ""
              : payload.filepath_attachment || "",
          modifier_id: modifier.id,
        },
      });

      if (
        existingSubmission?.status === SubmissionStatus.REJECTED &&
        !isAdminUser(modifier)
      ) {
        throw new Error("Pengajuan yang sudah ditolak permanen tidak dapat diubah atau diajukan ulang.");
      }

      if (
        existingSubmission?.status === SubmissionStatus.DRAFT &&
        payload.status === SubmissionStatus.POSTED
      ) {
        await this.initializeVerificationStages(tx, submission, pendingEmails);
      } else if (
        (existingSubmission?.status == SubmissionStatus.REVISION ||
          existingSubmission?.status == SubmissionStatus.REJECTED) &&
        payload.status == SubmissionStatus.POSTED
      ) {
        // Reset verifications (jaga status NEEDS_REPLACEMENT jika verifier_id == creator_id) dan mulai lagi dari tahap 1
        await tx.tbl_submission_verification.updateMany({
          where: {
            submission_id,
            ...(submission.creator_id
              ? { verifier_id: { not: submission.creator_id } }
              : {}),
          },
          data: {
            status: "PENDING",
            remarks: null,
            acted_at: null,
          },
        });
        if (submission.creator_id) {
          await tx.tbl_submission_verification.updateMany({
            where: {
              submission_id,
              verifier_id: submission.creator_id,
            },
            data: {
              status: "NEEDS_REPLACEMENT",
              remarks: "Menunggu Admin menunjuk verifikator pengganti",
              acted_at: null,
            },
          });
        }

        await tx.tbl_submission.update({
          where: { id: submission_id },
          data: { current_stage: 1 },
        });

        const firstVerification = await tx.tbl_submission_verification.findFirst({
          where: { submission_id, stage: 1 },
        });
        const stage1Name =
          firstVerification?.stage_name || "Verifikasi Kepala Unit";
        if (firstVerification?.status === "NEEDS_REPLACEMENT") {
          await this.notifyAdminsForReplacement(tx, {
            submissionId: submission.id,
            title: submission.title,
            stage: 1,
            stageName: stage1Name,
            creatorName: modifier.nama,
            pendingEmails,
          });
        } else {
          await this.notifyStageVerifiers(tx, {
            stage: 1,
            submissionId: submission.id,
            title: "Pengajuan Diajukan Ulang (Revisi)",
            message: `Pengajuan "${submission.title}" telah diperbaiki dan diajukan kembali untuk ${stage1Name} (Tahap 1).`,
            extraUserIds: [firstVerification?.verifier_id],
            excludeUserIds: [submission.creator_id],
            pendingEmails,
          });
        }
      } else if (existingSubmission?.status == SubmissionStatus.REVISION) {
        await tx.tbl_submission.update({
          where: { id: submission.id },
          data: { status: SubmissionStatus.REVISION },
        });
      } else if (existingSubmission?.status == SubmissionStatus.REJECTED) {
        await tx.tbl_submission.update({
          where: { id: submission.id },
          data: { status: SubmissionStatus.DRAFT },
        });
      }

      await tx.tbl_submission_user.deleteMany({
        where: { submission_id },
      });
      if (users.length > 0) {
        await tx.tbl_submission_user.createMany({
          data: users.map((user) => ({
            user_id: user,
            submission_id,
          })),
        });
      }

      await tx.tbl_submission_group.deleteMany({
        where: { submission_id },
      });
      if (groups.length > 0) {
        await tx.tbl_submission_group.createMany({
          data: groups.map((group) => ({
            group_id: group,
            submission_id,
          })),
        });
      }

      await tx.tbl_submission_unit.deleteMany({
        where: { submission_id },
      });
      if (units.length > 0) {
        await tx.tbl_submission_unit.createMany({
          data: units.map((unit) => ({
            unit_name: unit,
            submission_id,
          })),
        });
      }

      await this.recordDocumentVersion(tx, {
        submissionId: submission.id,
        filepath: submission.filepath,
        editorContent: submission.editor_content,
        status:
          payload.status === SubmissionStatus.POSTED
            ? SubmissionStatus.POSTED
            : existingSubmission?.status || payload.status,
        creatorId: modifier.id,
        isActive: false,
        notes:
          existingSubmission?.status === SubmissionStatus.REVISION
            ? "Perbaikan dokumen hasil revisi"
            : "Pembaruan dokumen pengajuan",
      });

      await tx.tbl_submission_log.create({
        data: {
          creator_id: modifier.id,
          submission_id: submission.id,

          status: SubmissionStatus.DRAFT,
          remarks: `${modifier.nama} mengubah surat keputusan ${submission.title}`,
        },
      });

      return submission;
    });
    this.dispatchPendingEmails(pendingEmails);
    return result;
  }

  private createDocumentList({
    items,
    type = "Numeric",
    isFirstLower = false,
  }: {
    items: Prisma.JsonValue;
    type: "Numeric" | "Alphabet" | "NumAlphabet";
    isFirstLower?: boolean;
  }): { no: string; text: string }[] {
    if (!Array.isArray(items) || items.length === 0) return [];

    return items.map((element, i) => {
      const index = i + 1;

      let no: string | number;
      if (type === "Numeric") {
        no = index.toString();
      } else if (type === "Alphabet") {
        no = String.fromCharCode(97 + i).toLowerCase();
      } else if (type === "NumAlphabet") {
        no = NUM_ALPHABET[i] || `KE-${index}`;
      } else {
        throw new Error("Invalid type provided");
      }

      let text = element as string;
      if (isFirstLower) {
        text = text.charAt(0).toLowerCase() + text.slice(1);
      }

      return { no, text };
    });
  }

  async UpdateStatus({
    submission_id,
    status,

    reject_remarks,
  }: {
    submission_id: string;
    status: string;

    reject_remarks?: string;
  }) {
    const pendingEmails: PendingEmail[] = [];
    const result = await prisma.$transaction(async (tx) => {
      if (
        status === SubmissionStatus.APPROVED ||
        status === SubmissionStatus.PUBLISHED
      ) {
        const current = await tx.tbl_submission.findFirst({
          where: { id: submission_id, is_deleted: false },
          include: { verifications: { orderBy: { stage: "asc" } } },
        });
        if (!current) throw new Error("Pengajuan tidak ditemukan.");
        if (
          status === SubmissionStatus.PUBLISHED &&
          current.status !== SubmissionStatus.APPROVED
        ) {
          throw new Error(
            "Pengajuan hanya dapat diterbitkan setelah berstatus APPROVED."
          );
        }
        this.assertAllStagesApproved(current);
      }

      const submission = await tx.tbl_submission.update({
        where: { id: submission_id },
        include: { creator: true },
        data: {
          status,
          ...(status === SubmissionStatus.POSTED && { submitted_at: new Date() }),
          ...(status === SubmissionStatus.PUBLISHED && { published_at: new Date() }),
        },
      });

      if (status === SubmissionStatus.POSTED) {
        await this.initializeVerificationStages(tx, submission, pendingEmails);
      }

      switch (status) {
        case SubmissionStatus.APPROVED:
          if (!submission.filepath) {
            const list_consider = this.createDocumentList({
              items: submission.list_consider,
              type: "Alphabet",
            });
            const list_observe = this.createDocumentList({
              items: submission.list_observe,
              type: "Numeric",
            });
            const list_decide = this.createDocumentList({
              items: submission.list_decide,
              type: "NumAlphabet",
            });

            const filepath = await DocxTemplateService.submissionApproved({
              title: submission.title.toUpperCase(),
              list_consider: list_consider,
              list_observe: list_observe,
              list_decide: list_decide,
              date: moment(submission.pickup_plan).format("DD MMMM YYYY"),
              submissionId: submission.id,
            });

            if (!filepath) throw new Error("Gagal membuat surat keputusan");

            await tx.tbl_submission.update({
              where: { id: submission_id },
              data: { filepath },
            });
          }

          break;
      }

      await tx.tbl_submission_log.create({
        data: {
          creator_id: submission.creator_id,
          submission_id: submission.id,

          status,
          remarks: `Surat keputusan ${submission.title} telah diubah menjadi ${status}`,
          reject_remarks,
        },
      });

      return submission;
    });
    this.dispatchPendingEmails(pendingEmails);
    return result;
  }

  async AssignVerifiers({
    submission_id,
    verifiers,
    user,
  }: {
    submission_id: string;
    verifiers: { stage: number; stage_name?: string; verifier_id: string }[];
    user: tbm_user;
  }) {
    const pendingEmails: PendingEmail[] = [];
    const result = await prisma.$transaction(async (tx) => {
      const submission = await tx.tbl_submission.findFirst({
        where: { id: submission_id, is_deleted: false },
      });
      if (!submission) throw new Error("Pengajuan tidak ditemukan.");

      // Validate all verifiers exist in the database and exclude creator (anti self-approval)
      const verifierIds = verifiers.map((v) => v.verifier_id);
      if (submission.creator_id && verifierIds.includes(submission.creator_id)) {
        throw new Error(
          "Pengusul tidak dapat ditunjuk sebagai verifikator pada pengajuannya sendiri."
        );
      }
      const existingUsers = await tx.tbm_user.findMany({
        where: { id: { in: verifierIds }, is_deleted: false },
      });
      if (existingUsers.length !== verifierIds.length) {
        throw new Error(
          "Satu atau lebih verifikator yang dipilih tidak terdaftar di sistem."
        );
      }

      const dbStages = await tx.tbm_verification_stage.findMany({
        select: { id: true, name: true },
      });
      const stageNameMap: Record<number, string> = {
        1: "Verifikasi Kepala Unit",
        2: "Verifikasi Wakil Direktur",
        3: "Pengesahan Direktur",
        ...Object.fromEntries(dbStages.map((s) => [s.id, s.name])),
      };

      // Remove existing verifications for this submission
      await tx.tbl_submission_verification.deleteMany({
        where: { submission_id },
      });

      // Insert new verifiers
      await tx.tbl_submission_verification.createMany({
        data: verifiers.map((v) => ({
          submission_id,
          stage: v.stage,
          stage_name:
            v.stage_name || stageNameMap[v.stage] || `Tahap ${v.stage}`,
          verifier_id: v.verifier_id,
          status: "PENDING",
        })),
      });

      const updatedSubmission = await tx.tbl_submission.update({
        where: { id: submission_id },
        data: {
          total_stages: verifiers.length,
          current_stage: 1,
          status: SubmissionStatus.POSTED,
          submitted_at: new Date(),
        },
      });

      await tx.tbl_submission_log.create({
        data: {
          creator_id: user.id,
          submission_id,
          status: SubmissionStatus.POSTED,
          remarks: `${user.nama} mengatur alur verifikasi ${verifiers.length} tahap untuk ${submission.title}`,
        },
      });

      // Send in-app notification to Stage 1 verifier (Administrasi)
      const firstVerifier = verifiers.find((v) => v.stage === 1);
      if (firstVerifier) {
        const stage1Name =
          firstVerifier.stage_name ||
          stageNameMap[1] ||
          "Verifikasi Administrasi";
        await tx.tbl_notification.create({
          data: {
            user_id: firstVerifier.verifier_id,
            title: `Tugas ${stage1Name} (Tahap 1)`,
            message: `Pengajuan SK "${submission.title}" menunggu peninjauan dan verifikasi administrasi Anda.`,
            link: `/submission/${submission.id}`,
          },
        });
        pendingEmails.push({
          userIds: [firstVerifier.verifier_id],
          subject: `Tugas ${stage1Name} (Tahap 1)`,
          message: `Pengajuan SK "${submission.title}" menunggu peninjauan dan verifikasi administrasi Anda.`,
          link: `/submission/${submission.id}`,
        });
      }

      return updatedSubmission;
    });
    this.dispatchPendingEmails(pendingEmails);
    return result;
  }

  async VerifySubmission({
    submission_id,
    action,
    remarks,
    expected_stage,
    user,
  }: {
    submission_id: string;
    action: "APPROVE" | "REVISION" | "REJECT";
    remarks?: string;
    expected_stage?: number;
    user: tbm_user;
  }) {
    const pendingEmails: PendingEmail[] = [];
    const result = await prisma.$transaction(async (tx) => {
      const submission = await tx.tbl_submission.findFirst({
        where: { id: submission_id, is_deleted: false },
        include: {
          verifications: {
            orderBy: { stage: "asc" },
            include: { verifier: true },
          },
          creator: true,
        },
      });

      if (!submission) throw new Error("Pengajuan tidak ditemukan.");
      if (submission.status !== SubmissionStatus.POSTED) {
        throw new Error(
          `Pengajuan berstatus ${submission.status}, hanya pengajuan DIPOSTING yang dapat diverifikasi.`
        );
      }
      if (
        expected_stage !== undefined &&
        submission.current_stage !== Number(expected_stage)
      ) {
        throw new Error(
          `Tahap ${expected_stage} sudah diputuskan oleh verifikator lain (saat ini di Tahap ${submission.current_stage}).`
        );
      }

      const currentVerification = submission.verifications.find(
        (v) => v.stage === submission.current_stage
      );

      if (!currentVerification) {
        throw new Error(
          `Verifikasi tahap ${submission.current_stage} belum dikonfigurasi.`
        );
      }

      const stageConfig = await tx.tbm_verification_stage.findUnique({
        where: { id: submission.current_stage },
        include: { verifiers: true },
      });

      let isUnitLeaderForCreator = false;
      if (stageConfig?.is_by_unit && submission.creator?.unit) {
        const unit = await tx.tbm_unit.findFirst({
          where: { name: submission.creator.unit, is_deleted: false },
        });
        isUnitLeaderForCreator = unit?.leader_id === user.id;
      }

      if (submission.creator_id && submission.creator_id === user.id) {
        throw new Error(
          "Anda tidak dapat memverifikasi pengajuan yang Anda buat sendiri."
        );
      }

      if (currentVerification.status === "NEEDS_REPLACEMENT") {
        throw new Error(
          `Tahap ${submission.current_stage} memerlukan penunjukan verifikator pengganti oleh Admin terlebih dahulu sebelum dapat diverifikasi.`
        );
      }

      // Bila tahap memiliki verifier_id, hanya orang tersebut yang boleh memutus (Admin wajib lewat ReplaceStageVerifier)
      const isStageCandidate = Boolean(
        stageConfig?.verifiers.some((v) => v.user_id === user.id)
      );
      const isAuthorized = currentVerification.verifier_id
        ? currentVerification.verifier_id === user.id ||
          currentVerification.verifier?.nip === user.nip ||
          currentVerification.verifier_id === user.nip
        : isStageCandidate || isUnitLeaderForCreator;

      if (!isAuthorized) {
        throw new Error(
          "Anda tidak memiliki hak akses untuk memverifikasi tahap ini. Admin harus mengganti verifikator terlebih dahulu."
        );
      }

      const nextStepStatus =
        action === "APPROVE"
          ? "APPROVED"
          : action === "REVISION"
          ? "REVISION"
          : "REJECTED";

      const stepLock = await tx.tbl_submission_verification.updateMany({
        where: { id: currentVerification.id, status: "PENDING" },
        data: {
          verifier_id: user.id,
          status: nextStepStatus,
          remarks: remarks || "",
          acted_at: new Date(),
        },
      });

      if (stepLock.count === 0) {
        throw new Error(
          "Tahap verifikasi ini sudah diputuskan oleh verifikator lain."
        );
      }

      if (action === "REVISION") {
        const subLock = await tx.tbl_submission.updateMany({
          where: {
            id: submission_id,
            status: SubmissionStatus.POSTED,
            current_stage: submission.current_stage,
          },
          data: { status: SubmissionStatus.REVISION },
        });
        if (subLock.count === 0) {
          throw new Error("Status pengajuan sudah berubah oleh verifikator lain.");
        }

        const updated = await tx.tbl_submission.findUnique({
          where: { id: submission_id },
        });

        await tx.tbl_submission_log.create({
          data: {
            creator_id: user.id,
            submission_id,
            status: SubmissionStatus.REVISION,
            remarks: `Diminta revisi pada ${currentVerification.stage_name || `Tahap ${submission.current_stage}`} oleh ${user.nama}`,
            reject_remarks: remarks,
          },
        });

        if (submission.creator_id) {
          const title = "Pengajuan SK Perlu Revisi";
          const message = `Pengajuan "${submission.title}" perlu diperbaiki pada ${currentVerification.stage_name || `Tahap ${submission.current_stage}`}. Catatan: ${remarks}`;
          await tx.tbl_notification.create({
            data: {
              user_id: submission.creator_id,
              title,
              message,
              link: `/submission/${submission.id}`,
            },
          });
          pendingEmails.push({
            userIds: [submission.creator_id],
            subject: title,
            message,
            link: `/submission/${submission.id}`,
          });
        }

        return updated;
      }

      if (action === "REJECT") {
        const subLock = await tx.tbl_submission.updateMany({
          where: {
            id: submission_id,
            status: SubmissionStatus.POSTED,
            current_stage: submission.current_stage,
          },
          data: { status: SubmissionStatus.REJECTED },
        });
        if (subLock.count === 0) {
          throw new Error("Status pengajuan sudah berubah oleh verifikator lain.");
        }

        const updated = await tx.tbl_submission.findUnique({
          where: { id: submission_id },
        });

        await tx.tbl_submission_log.create({
          data: {
            creator_id: user.id,
            submission_id,
            status: SubmissionStatus.REJECTED,
            remarks: `Ditolak pada ${currentVerification.stage_name || `Tahap ${submission.current_stage}`} oleh ${user.nama}`,
            reject_remarks: remarks,
          },
        });

        if (submission.creator_id) {
          const title = "Pengajuan SK Ditolak";
          const message = `Pengajuan "${submission.title}" ditolak pada ${currentVerification.stage_name || `Tahap ${submission.current_stage}`}. Alasan: ${remarks}`;
          await tx.tbl_notification.create({
            data: {
              user_id: submission.creator_id,
              title,
              message,
              link: `/submission/${submission.id}`,
            },
          });
          pendingEmails.push({
            userIds: [submission.creator_id],
            subject: title,
            message,
            link: `/submission/${submission.id}`,
          });
        }

        return updated;
      }

      // If APPROVE:
      await tx.tbl_submission_log.create({
        data: {
          creator_id: user.id,
          submission_id,
          status: `TAHAP_${submission.current_stage}_DISETUJUI`,
          remarks: `Disetujui pada ${currentVerification.stage_name || `Tahap ${submission.current_stage}`} oleh ${user.nama}`,
        },
      });

      const isFinalStage = submission.current_stage >= submission.total_stages;

      if (!isFinalStage) {
        const nextStage = submission.current_stage + 1;
        const subLock = await tx.tbl_submission.updateMany({
          where: {
            id: submission_id,
            status: SubmissionStatus.POSTED,
            current_stage: submission.current_stage,
          },
          data: { current_stage: nextStage },
        });
        if (subLock.count === 0) {
          throw new Error("Status pengajuan sudah berubah oleh verifikator lain.");
        }

        const updated = await tx.tbl_submission.findUnique({
          where: { id: submission_id },
        });

        const stageNameMap: Record<number, string> = {
          1: "Verifikasi Kepala Unit",
          2: "Verifikasi Wakil Direktur",
          3: "Pengesahan Direktur",
        };

        const nextVerification = submission.verifications.find(
          (v) => v.stage === nextStage
        );
        const nextStageName =
          nextVerification?.stage_name ||
          stageNameMap[nextStage] ||
          `Tahap ${nextStage}`;

        if (nextVerification?.status === "NEEDS_REPLACEMENT") {
          await this.notifyAdminsForReplacement(tx, {
            submissionId: submission.id,
            title: submission.title,
            stage: nextStage,
            stageName: nextStageName,
            creatorName: submission.creator?.nama,
            pendingEmails,
          });
        } else {
          await this.notifyStageVerifiers(tx, {
            stage: nextStage,
            submissionId: submission.id,
            title: `Tugas ${nextStageName} (Tahap ${nextStage})`,
            message: `Pengajuan "${submission.title}" menunggu peninjauan dan keputusan Anda.`,
            extraUserIds: [nextVerification?.verifier_id],
            excludeUserIds: [submission.creator_id],
            pendingEmails,
          });
        }

        return updated;
      }

      // FINAL APPROVAL: preserve existing Word document edited by proposer, or generate from legacy template
      let finalFilepath = submission.filepath;
      if (!finalFilepath) {
        const list_consider = this.createDocumentList({
          items: submission.list_consider,
          type: "Alphabet",
        });
        const list_observe = this.createDocumentList({
          items: submission.list_observe,
          type: "Numeric",
        });
        const list_decide = this.createDocumentList({
          items: submission.list_decide,
          type: "NumAlphabet",
        });

        finalFilepath = await DocxTemplateService.submissionApproved({
          title: submission.title.toUpperCase(),
          list_consider,
          list_observe,
          list_decide,
          date: moment(submission.pickup_plan).format("DD MMMM YYYY"),
          submissionId: submission.id,
        });

        if (!finalFilepath) throw new Error("Gagal membuat borang surat keputusan");
      }

      const finalLock = await tx.tbl_submission.updateMany({
        where: {
          id: submission_id,
          status: SubmissionStatus.POSTED,
          current_stage: submission.current_stage,
        },
        data: {
          status: SubmissionStatus.APPROVED,
          filepath: finalFilepath,
        },
      });
      if (finalLock.count === 0) {
        throw new Error("Status pengajuan sudah berubah oleh verifikator lain.");
      }

      const updated = await tx.tbl_submission.findUnique({
        where: { id: submission_id },
      });

      await this.recordDocumentVersion(tx, {
        submissionId: submission.id,
        filepath: finalFilepath,
        editorContent: submission.editor_content,
        status: SubmissionStatus.APPROVED,
        creatorId: user.id,
        isActive: true,
        notes: "Versi disetujui seluruh tahap verifikasi",
      });

      await tx.tbl_submission_log.create({
        data: {
          creator_id: user.id,
          submission_id,
          status: SubmissionStatus.APPROVED,
          remarks: `Seluruh tahap verifikasi telah disetujui. Naskah borang SK otomatis dibuat.`,
        },
      });

      if (submission.creator_id) {
        const title = "Pengajuan SK Disetujui Penuh";
        const message = `Pengajuan "${submission.title}" telah disetujui pada seluruh tahap verifikasi dan siap diterbitkan.`;
        await tx.tbl_notification.create({
          data: {
            user_id: submission.creator_id,
            title,
            message,
            link: `/submission/${submission.id}`,
          },
        });
        pendingEmails.push({
          userIds: [submission.creator_id],
          subject: title,
          message,
          link: `/submission/${submission.id}`,
        });
      }

      return updated;
    });
    this.dispatchPendingEmails(pendingEmails);
    return result;
  }

  async ReplaceStageVerifier({
    submission_id,
    stage,
    verifier_id,
    actor,
  }: {
    submission_id: string;
    stage: number;
    verifier_id: string;
    actor: tbm_user;
  }) {
    const pendingEmails: PendingEmail[] = [];
    const result = await prisma.$transaction(async (tx) => {
      const submission = await tx.tbl_submission.findFirst({
        where: { id: submission_id, is_deleted: false },
        include: {
          verifications: {
            orderBy: { stage: "asc" },
            include: { verifier: true },
          },
        },
      });

      if (!submission) throw new Error("Pengajuan tidak ditemukan.");
      if (
        (
          [
            SubmissionStatus.APPROVED,
            SubmissionStatus.PUBLISHED,
            SubmissionStatus.REJECTED,
          ] as string[]
        ).includes(submission.status)
      ) {
        throw new Error(
          `Tidak dapat mengganti verifikator karena pengajuan berstatus ${submission.status}.`
        );
      }

      const replacement = await tx.tbm_user.findFirst({
        where: {
          OR: [{ id: verifier_id }, { nip: verifier_id }],
          is_deleted: false,
          is_active: true,
        },
      });
      if (!replacement) {
        throw new Error("Pegawai pengganti tidak ditemukan atau tidak aktif.");
      }

      if (submission.creator_id && replacement.id === submission.creator_id) {
        throw new Error(
          "Pengusul tidak boleh ditunjuk sebagai verifikator untuk pengajuannya sendiri."
        );
      }

      const targetVerification = submission.verifications.find(
        (v) => v.stage === Number(stage)
      );
      if (!targetVerification) {
        throw new Error(`Tahap verifikasi ${stage} tidak ditemukan pada surat ini.`);
      }
      if (targetVerification.status === "APPROVED") {
        throw new Error(`Tahap ${stage} sudah disetujui dan tidak dapat diganti.`);
      }

      const stageName = targetVerification.stage_name || `Tahap ${stage}`;

      await tx.tbl_submission_verification.update({
        where: { id: targetVerification.id },
        data: {
          verifier_id: replacement.id,
          status: "PENDING",
          remarks: null,
          acted_at: null,
        },
      });

      await tx.tbl_submission_log.create({
        data: {
          creator_id: actor.id,
          submission_id,
          status: submission.status,
          remarks: `Admin (${actor.nama}) menunjuk ${replacement.nama} sebagai verifikator pengganti pada ${stageName} (Tahap ${stage}).`,
        },
      });

      const notifTitle = `Ditunjuk sebagai Verifikator Pengganti (${stageName})`;
      const notifMessage = `Anda ditunjuk oleh Admin sebagai verifikator pengganti pada Tahap ${stage} (${stageName}) untuk pengajuan "${submission.title}".`;
      await tx.tbl_notification.create({
        data: {
          user_id: replacement.id,
          title: notifTitle,
          message: notifMessage,
          link: `/submission/${submission.id}`,
        },
      });
      pendingEmails.push({
        userIds: [replacement.id],
        subject: notifTitle,
        message: notifMessage,
        link: `/submission/${submission.id}`,
      });

      return await tx.tbl_submission.findUnique({
        where: { id: submission_id },
        include: {
          verifications: {
            orderBy: { stage: "asc" },
            include: { verifier: true },
          },
        },
      });
    });
    this.dispatchPendingEmails(pendingEmails);
    return result;
  }

  async Publish({
    submission_id,
    data,
    creator,
  }: {
    submission_id: string;
    data: SubmissionPublishSchema;
    creator: tbm_user;
  }) {
    // Use submission's existing tags (users/groups/units) as a fallback when
    // the publish payload does not explicitly provide them. This ensures that
    // access tags are preserved after publishing.
    const submissionRelations = await prisma.tbl_submission.findFirst({
      where: { id: submission_id, is_deleted: false },
      include: {
        users: true,
        groups: true,
        units: true,
        creator: true,
        verifications: {
          include: { verifier: true },
          orderBy: { stage: "desc" },
        },
      },
    });
    if (!submissionRelations) {
      throw new Error("Pengajuan tidak ditemukan.");
    }
    if (submissionRelations.status !== SubmissionStatus.APPROVED) {
      throw new Error(
        `Pengajuan berstatus ${submissionRelations.status}. Hanya pengajuan berstatus APPROVED yang dapat diterbitkan.`
      );
    }
    this.assertAllStagesApproved(submissionRelations);

    const submissionUsers =
      submissionRelations.users?.map((u: any) => u.user_id) ?? [];
    const submissionGroups =
      submissionRelations.groups?.map((g: any) => g.group_id) ?? [];
    const submissionUnits =
      submissionRelations.units?.map((u: any) => u.unit_name) ?? [];

    const resolvedType =
      data.type || submissionRelations.type || "SURAT_KEPUTUSAN";
    const resolvedUnits =
      data.units && data.units.length > 0 ? data.units : submissionUnits;

    let finalCode = (data.code || "").trim();
    let shouldConsumeNumber = !finalCode || data.auto_number === true;
    if (!shouldConsumeNumber && data.auto_number === undefined && finalCode) {
      const preview = await numberingRepository.preview(
        resolvedType,
        resolvedUnits[0]
      );
      if (preview.suggested_code === finalCode) {
        shouldConsumeNumber = true;
      }
    }
    if (shouldConsumeNumber) {
      const generated = await prisma.$transaction((tx) =>
        numberingRepository.consumeNextNumber(
          tx,
          resolvedType,
          resolvedUnits[0]
        )
      );
      if (!finalCode) {
        finalCode = generated.code;
      }
    }

    const approvedSigner = submissionRelations.verifications.find(
      (v) => v.status === "APPROVED" && v.verifier
    )?.verifier;
    const signer = approvedSigner || submissionRelations.creator || creator;

    const dateText = new Date(data.date).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });

    const barcode = await generateDocumentBarcode({
      document_id: submission_id,
      nama: signer.nama,
      nik: signer.nip,
      judul_dokumen: data.title,
      nomor_surat: finalCode,
      tanggal_terbit: dateText,
      tte_link: signer.tte_link,
    });

    const sourceFilepath = (
      data.filepath ||
      submissionRelations.filepath ||
      ""
    ).trim();

    const publishedEditorContent = submissionRelations.editor_content
      ? replaceNumberPlaceholders(submissionRelations.editor_content, finalCode, {
          escapeHtml: true,
        })
      : submissionRelations.editor_content;

    let finalFilepath = sourceFilepath;
    if (!sourceFilepath.toLowerCase().endsWith(".pdf")) {
      const escapeHtml = (v: string) =>
        v.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch] as string));
      const toHtmlList = (label: string, val: Prisma.JsonValue | null | undefined) =>
        Array.isArray(val) && val.length > 0
          ? `<p><strong>${escapeHtml(label)}:</strong></p><ol>${val.map((i) => `<li>${escapeHtml(String(i))}</li>`).join("")}</ol>`
          : "";

      const structuredHtml =
        !publishedEditorContent && !sourceFilepath
          ? [
              toHtmlList("Menimbang", submissionRelations.list_consider),
              toHtmlList("Mengingat", submissionRelations.list_observe),
              toHtmlList("Memutuskan", submissionRelations.list_decide),
            ]
              .filter(Boolean)
              .join("")
          : null;

      const generatedPdf = await generateOfficialPdf({
        outputFilename: `SK-${submission_id}-${Date.now()}.pdf`,
        title: data.title,
        code: finalCode,
        type: resolvedType,
        dateText,
        bodyHtml: publishedEditorContent || structuredHtml,
        docxFilepath: sourceFilepath || null,
        signerName: signer.nama,
        signerNip: signer.nip,
        signerRole:
          signer.staff ||
          normalizeUserRole(signer) ||
          "Penandatangan",
        tteLink: signer.tte_link,
        qrDataUrl: barcode.qrDataUrl,
        qrFilePath: barcode.qrFilePath,
      });
      finalFilepath = generatedPdf.pdfRelativePath;
    }

    const pendingEmails: PendingEmail[] = [];
    const result = await prisma.$transaction(async (tx) => {
      await documentRepository.store({
        body: {
          type: resolvedType,
          code: finalCode,
          name: data.title,
          date: data.date,
          filepath: finalFilepath,
          pdf_filepath: finalFilepath,
          barcode_payload: barcode.payloadJson,

          // If the publish payload provides tags, use them; otherwise
          // fall back to the tags already attached to the submission.
          users:
            data.users && data.users.length > 0
              ? data.users
              : submissionUsers,
          groups:
            data.groups && data.groups.length > 0
              ? data.groups
              : submissionGroups,
          units: resolvedUnits,

          remarks: "",

          submission_id,
        },
        creator,
        tx,
      });

      const submission = await tx.tbl_submission.update({
        where: { id: submission_id },
        data: {
          filepath: finalFilepath,
          ...(publishedEditorContent !== null &&
            publishedEditorContent !== undefined && {
              editor_content: publishedEditorContent,
            }),
          status: SubmissionStatus.PUBLISHED,
          published_at: new Date(),
        },
      });

      await this.recordDocumentVersion(tx, {
        submissionId: submission.id,
        filepath: finalFilepath,
        editorContent: submission.editor_content,
        status: SubmissionStatus.PUBLISHED,
        creatorId: creator.id,
        isActive: true,
        notes: `Versi resmi terbit (${finalCode})`,
      });

      await tx.tbl_submission_log.create({
        data: {
          creator_id: creator.id,
          submission_id: submission.id,

          status: SubmissionStatus.PUBLISHED,
          remarks: `${creator.nama} telah mempublish surat keputusan ${submission.title}`,
        },
      });

      const notifyUserIds = [
        ...(submission.creator_id ? [submission.creator_id] : []),
        ...(data.users && data.users.length > 0 ? data.users : submissionUsers),
      ];
      if (notifyUserIds.length > 0) {
        pendingEmails.push({
          userIds: notifyUserIds,
          subject: "Dokumen Resmi Diterbitkan",
          message: `Naskah "${submission.title}" dengan nomor ${finalCode} telah resmi diterbitkan.`,
          link: `/submission/${submission.id}`,
        });
      }

      return submission;
    });
    this.dispatchPendingEmails(pendingEmails);
    return result;
  }

  async Destroy(submission_id: string) {
    return await prisma.tbl_submission.update({
      where: { id: submission_id },
      data: { is_deleted: true },
    });
  }
}

export default new SubmissionRepository();
