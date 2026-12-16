import prisma from "../../lib/prisma";
import { SubmissionStatus } from "../submission/submission.Schema";
import { USER_ROLE, normalizeUserRole } from "../../constants";

class VerificationRepository {
  async GetUserVerifierStages(user?: {
    id?: string;
    nip?: string;
    is_admin?: boolean;
    role?: string | null;
  } | null): Promise<number[]> {
    if (!user?.id) return [];
    if (user.is_admin || normalizeUserRole(user) === USER_ROLE.ADMIN) {
      return [1, 2, 3];
    }

    const [stageLinks, ledUnits, pendingAssigned] = await Promise.all([
      prisma.tbm_verification_stage_verifier.findMany({
        where: { user_id: user.id },
        select: { stage_id: true },
      }),
      prisma.tbm_unit.findMany({
        where: { leader_id: user.id, is_deleted: false },
        select: { id: true },
      }),
      prisma.tbl_submission_verification.findMany({
        where: {
          verifier_id: user.id,
          status: "PENDING",
          submission: {
            is_deleted: false,
            status: SubmissionStatus.POSTED,
            creator_id: { not: user.id },
          },
        },
        select: { stage: true },
      }),
    ]);

    const stages = new Set<number>(stageLinks.map((s) => s.stage_id));
    if (ledUnits.length > 0) stages.add(1);
    for (const p of pendingAssigned) stages.add(p.stage);

    return Array.from(stages).sort((a, b) => a - b);
  }

  async GetStages() {
    let stages = await prisma.tbm_verification_stage.findMany({
      orderBy: { id: "asc" },
      include: {
        verifiers: {
          include: {
            user: true,
          },
        },
      },
    });

    if (stages.length === 0) {
      // Seed default 3 stages: Kepala Unit -> Wakil Direktur -> Direktur Polibatam
      await prisma.tbm_verification_stage.createMany({
        data: [
          {
            id: 1,
            name: "Verifikasi Kepala Unit",
            is_by_unit: true,
            description: "Verifikasi oleh Atasan Langsung / Kepala Unit pengusul",
          },
          {
            id: 2,
            name: "Verifikasi Wakil Direktur",
            is_by_unit: false,
            description: "Verifikasi oleh Wakil Direktur terkait",
          },
          {
            id: 3,
            name: "Pengesahan Direktur",
            is_by_unit: false,
            description: "Persetujuan akhir oleh Direktur Polibatam",
          },
        ],
      });

      const defaultUsers = await prisma.tbm_user.findMany({
        where: {
          nip: { in: ["198001012005", "197903032003", "wadir", "direktur"] },
          is_deleted: false,
        },
      });

      for (const u of defaultUsers) {
        const stageId =
          u.nip === "198001012005"
            ? 1
            : u.nip === "197903032003" || u.nip === "wadir"
            ? 2
            : 3;
        await prisma.tbm_verification_stage_verifier
          .create({
            data: {
              stage_id: stageId,
              user_id: u.id,
            },
          })
          .catch(() => {});
      }

      stages = await prisma.tbm_verification_stage.findMany({
        orderBy: { id: "asc" },
        include: {
          verifiers: {
            include: {
              user: true,
            },
          },
        },
      });
    }

    return stages.map((s) => ({
      stage: s.id,
      name: s.name,
      description: s.description,
      is_by_unit: s.is_by_unit,
      verifiers: s.verifiers
        .map((v) => v.user)
        .filter((u) => u && !u.is_deleted),
    }));
  }

  async AddVerifier({ stage, nip }: { stage: number; nip: string }) {
    const user = await prisma.tbm_user.findFirst({
      where: {
        OR: [{ nip: String(nip) }, { id: String(nip) }],
        is_deleted: false,
      },
    });

    if (!user) {
      throw new Error(`Pegawai dengan NIP ${nip} tidak ditemukan.`);
    }

    const stageRecord = await prisma.tbm_verification_stage.findUnique({
      where: { id: Number(stage) },
    });

    if (!stageRecord) {
      throw new Error(`Tahap verifikasi ${stage} tidak valid.`);
    }

    const existing = await prisma.tbm_verification_stage_verifier.findUnique({
      where: {
        stage_id_user_id: {
          stage_id: Number(stage),
          user_id: user.id,
        },
      },
    });

    if (existing) {
      throw new Error(`${user.nama} sudah terdaftar pada Tahap ${stage}.`);
    }

    await prisma.tbm_verification_stage_verifier.create({
      data: {
        stage_id: Number(stage),
        user_id: user.id,
      },
    });

    return {
      message: `${user.nama} berhasil ditambahkan sebagai Verifikator Tahap ${stage}.`,
      user,
    };
  }

  async RemoveVerifier({ stage, nip }: { stage: number; nip: string }) {
    const user = await prisma.tbm_user.findFirst({
      where: {
        OR: [{ nip: String(nip) }, { id: String(nip) }],
      },
    });

    if (!user) {
      throw new Error(`Pegawai dengan NIP ${nip} tidak ditemukan.`);
    }

    await prisma.tbm_verification_stage_verifier.deleteMany({
      where: {
        stage_id: Number(stage),
        user_id: user.id,
      },
    });

    return {
      message: `${user.nama} berhasil dihapus dari daftar Verifikator Tahap ${stage}.`,
    };
  }

  async GetApprovals({
    stage = 1,
    page = 1,
    page_size = 10,
    search = "",
    user,
  }: {
    stage?: number;
    page?: number;
    page_size?: number;
    search?: string;
    user?: any;
  }) {
    const current_stage = Number(stage) || 1;
    const skip = (Number(page) - 1) * Number(page_size);
    const take = Number(page_size);

    if (!user?.id) {
      return {
        rows: [],
        pagination: {
          page: Number(page),
          page_size: Number(page_size),
          total_items: 0,
          total_pages: 1,
        },
        meta: {
          per_stage: { 1: 0, 2: 0, 3: 0 },
        },
      };
    }

    const isAdmin =
      Boolean(user?.is_admin) || normalizeUserRole(user) === USER_ROLE.ADMIN;

    const stageConfigs = await this.GetStages();
    const stageConfigMap = new Map<number, (typeof stageConfigs)[number]>();
    for (const sc of stageConfigs) stageConfigMap.set(sc.stage, sc);

    let ledUnitNames: string[] = [];
    if (!isAdmin && user?.id) {
      const units = await prisma.tbm_unit.findMany({
        where: { leader_id: user.id, is_deleted: false },
        select: { name: true },
      });
      ledUnitNames = units.map((u) => u.name);
    }

    const buildStageWhere = (targetStage: number): any => {
      const base: any = {
        is_deleted: false,
        status: SubmissionStatus.POSTED,
        current_stage: targetStage,
        ...(!isAdmin ? { creator_id: { not: user.id } } : {}),
      };

      if (isAdmin) return base;

      const sc = stageConfigMap.get(targetStage);
      const isGlobalStageVerifier = Boolean(
        sc?.verifiers?.some((v: any) => v.id === user.id || v.nip === user.nip)
      );

      const stageAccessOR: any[] = [
        {
          verifications: {
            some: {
              stage: targetStage,
              verifier_id: user.id,
              status: "PENDING",
            },
          },
        },
      ];

      if (targetStage === 1 && ledUnitNames.length > 0) {
        stageAccessOR.push({
          creator: { unit: { in: ledUnitNames } },
          verifications: {
            some: {
              stage: 1,
              status: "PENDING",
            },
          },
        });
      }

      return {
        ...base,
        AND: [
          {
            verifications: {
              some: {
                stage: targetStage,
                status: "PENDING",
              },
            },
          },
          ...(isGlobalStageVerifier ? [] : [{ OR: stageAccessOR }]),
        ],
      };
    };

    const whereStage1 = buildStageWhere(1);
    const whereStage2 = buildStageWhere(2);
    const whereStage3 = buildStageWhere(3);

    const activeWhereBase =
      current_stage === 1
        ? whereStage1
        : current_stage === 2
        ? whereStage2
        : buildStageWhere(current_stage);

    const whereStage: any = {
      ...activeWhereBase,
      ...(search ? { title: { contains: search, mode: "insensitive" } } : {}),
    };

    const [rows, total_items, count1, count2, count3] = await Promise.all([
      prisma.tbl_submission.findMany({
        where: whereStage,
        skip,
        take,
        orderBy: { updated_at: "desc" },
        include: {
          creator: true,
          units: true,
          attachments: true,
          verifications: {
            orderBy: { stage: "asc" },
            include: { verifier: true },
          },
        },
      }),
      prisma.tbl_submission.count({ where: whereStage }),
      prisma.tbl_submission.count({ where: whereStage1 }),
      prisma.tbl_submission.count({ where: whereStage2 }),
      prisma.tbl_submission.count({ where: whereStage3 }),
    ]);

    const formattedRows = rows.map((r) => {
      const totalStages = r.total_stages || 3;
      const stageDetails = Array.from({ length: totalStages }, (_, idx) => {
        const st = idx + 1;
        const v = r.verifications.find((x) => x.stage === st);
        const cfg = stageConfigMap.get(st);
        const needsReplacement = v?.status === "NEEDS_REPLACEMENT";
        const candidates = needsReplacement
          ? []
          : (cfg?.verifiers || []).filter(
              (u: any) => !r.creator_id || u.id !== r.creator_id
            );
        const assignedVerifier =
          !needsReplacement &&
          v?.verifier &&
          (!r.creator_id || v.verifier.id !== r.creator_id)
            ? v.verifier
            : null;
        const verifiersList = needsReplacement
          ? []
          : v?.status === "PENDING"
          ? assignedVerifier && candidates.length === 0
            ? [assignedVerifier]
            : candidates.length > 0
            ? candidates
            : assignedVerifier
            ? [assignedVerifier]
            : []
          : assignedVerifier
          ? [assignedVerifier]
          : candidates;

        return {
          stage: st,
          stage_name: v?.stage_name || cfg?.name || `Tahap ${st}`,
          status: v?.status || "PENDING",
          needs_replacement: needsReplacement,
          verifier: needsReplacement ? null : v?.verifier || null,
          acted_by: v && !["PENDING", "NEEDS_REPLACEMENT"].includes(v.status) ? v.verifier : null,
          acted_at: v && !["PENDING", "NEEDS_REPLACEMENT"].includes(v.status) ? v.acted_at || v.updated_at : null,
          remarks: v?.remarks || null,
          candidate_verifiers: verifiersList.map((u: any) => ({
            id: u.id,
            nip: u.nip,
            nama: u.nama,
            unit: u.unit,
          })),
        };
      });

      const currentStep = stageDetails.find((s) => s.stage === r.current_stage);

      return {
        id: r.id,
        title: r.title,
        type: r.type,
        status: r.status,
        current_stage: r.current_stage,
        needs_replacement: Boolean(currentStep?.needs_replacement),
        total_stages: totalStages,
        pickup_plan: r.pickup_plan,
        units: r.units.map((u) => u.unit_name),
        attachments_count: r.attachments.length || (r.is_attachment ? 1 : 0),
        creator: r.creator,
        created_at: r.created_at,
        stage_entered_at: r.updated_at,
        verifications: stageDetails,
        verification_steps: this.buildTrackingSteps(r, stageConfigs),
      };
    });

    return {
      rows: formattedRows,
      pagination: {
        page: Number(page),
        page_size: Number(page_size),
        total_items,
        total_pages: Math.max(1, Math.ceil(total_items / take)),
      },
      meta: {
        per_stage: { 1: count1, 2: count2, 3: count3 },
      },
    };
  }

  /** Bentuk payload progres tahapan seragam untuk stepper detail & hover preview. */
  buildTrackingSteps(
    submission: {
      status: string;
      creator_id?: string | null;
      current_stage?: number | null;
      total_stages?: number | null;
      verifications?: any[];
    },
    stageConfigs: { stage: number; name: string; is_by_unit?: boolean; verifiers: any[] }[] = []
  ) {
    const stageConfig =
      stageConfigs.length > 0
        ? stageConfigs.map((s) => ({
            stage: s.stage,
            name: s.name,
            is_by_unit: s.is_by_unit,
            verifiers: s.verifiers,
          }))
        : [
            { stage: 1, name: "Verifikasi Kepala Unit", is_by_unit: true, verifiers: [] as any[] },
            { stage: 2, name: "Verifikasi Wakil Direktur", is_by_unit: false, verifiers: [] as any[] },
            { stage: 3, name: "Pengesahan Direktur", is_by_unit: false, verifiers: [] as any[] },
          ];

    const verifications = submission.verifications || [];
    const currentStage = Number(submission.current_stage) || 1;
    const totalStages = Number(submission.total_stages) || 3;

    return stageConfig.map((sc) => {
      const v = verifications.find((x) => x.stage === sc.stage);
      let state = "PENDING";

      if (v?.status === "APPROVED") {
        state = "DONE";
      } else if (v?.status === "REVISION") {
        state = "REVISION";
      } else if (v?.status === "REJECTED") {
        state = "REJECTED";
      } else if (v?.status === "NEEDS_REPLACEMENT") {
        state = "NEEDS_REPLACEMENT";
      } else if (
        submission.status === SubmissionStatus.REVISION &&
        currentStage === sc.stage
      ) {
        state = "REVISION";
      } else if (
        submission.status === SubmissionStatus.REJECTED &&
        currentStage === sc.stage
      ) {
        state = "REJECTED";
      } else if (
        ["APPROVED", "PUBLISHED"].includes(submission.status) &&
        sc.stage <= totalStages
      ) {
        state = "DONE";
      } else if (
        submission.status !== SubmissionStatus.DRAFT &&
        sc.stage < currentStage
      ) {
        state = "DONE";
      } else if (
        sc.stage === currentStage &&
        submission.status === SubmissionStatus.POSTED
      ) {
        state = "CURRENT";
      }

      const acted = state === "DONE" || state === "REVISION" || state === "REJECTED";
      const nonCreatorCandidates = (sc.verifiers || []).filter(
        (u: any) => !submission.creator_id || u.id !== submission.creator_id
      );
      const validAssignedVerifier =
        v?.status !== "NEEDS_REPLACEMENT" &&
        v?.verifier &&
        (!submission.creator_id || v.verifier.id !== submission.creator_id)
          ? v.verifier
          : null;
      const candidateVerifiers =
        state === "NEEDS_REPLACEMENT"
          ? []
          : validAssignedVerifier && nonCreatorCandidates.length === 0
          ? [validAssignedVerifier]
          : sc.is_by_unit && validAssignedVerifier
          ? [validAssignedVerifier]
          : nonCreatorCandidates.length > 0
          ? nonCreatorCandidates
          : validAssignedVerifier
          ? [validAssignedVerifier]
          : [];

      return {
        stage: sc.stage,
        name: v?.stage_name || sc.name,
        state,
        needs_replacement: state === "NEEDS_REPLACEMENT",
        verifiers: acted && v?.verifier ? [v.verifier] : candidateVerifiers,
        acted_by: acted ? v?.verifier : null,
        acted_at: acted ? v?.acted_at || v?.updated_at : null,
        remarks: state === "REJECTED" || state === "REVISION" ? v?.remarks : null,
      };
    });
  }

  async GetTracking(submission_id: string) {
    const [submission, stageConfigs] = await Promise.all([
      prisma.tbl_submission.findFirst({
        where: { id: submission_id, is_deleted: false },
        include: {
          creator: true,
          verifications: {
            include: { verifier: true },
          },
          logs: {
            orderBy: { created_at: "desc" },
            include: { creator: true },
          },
        },
      }),
      this.GetStages(),
    ]);

    if (!submission) throw new Error("Pengajuan tidak ditemukan");

    return {
      current_stage: submission.current_stage,
      steps: this.buildTrackingSteps(submission, stageConfigs),
    };
  }
}

export default new VerificationRepository();
