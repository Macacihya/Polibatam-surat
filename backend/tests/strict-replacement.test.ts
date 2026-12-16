import { after, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import prisma from "../lib/prisma";
import submissionRepository from "../app/submission/submission.Repository";
import verificationRepository from "../app/verification/verification.Repository";
import { USER_ROLE } from "../constants";

type AnyRecord = Record<string, any>;

function matchesWhere(row: AnyRecord, where: AnyRecord = {}): boolean {
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === "OR" && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (key === "AND" && Array.isArray(cond)) {
      if (!cond.every((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (cond !== null && typeof cond === "object" && !Array.isArray(cond) && !(cond instanceof Date)) {
      if ("not" in cond) {
        if (row[key] === cond.not) return false;
        continue;
      }
      if ("in" in cond && Array.isArray(cond.in)) {
        if (!cond.in.includes(row[key])) return false;
        continue;
      }
      if ("notIn" in cond && Array.isArray(cond.notIn)) {
        if (cond.notIn.includes(row[key])) return false;
        continue;
      }
      if ("some" in cond) {
        const list = Array.isArray(row[key]) ? row[key] : [];
        if (!list.some((item: AnyRecord) => matchesWhere(item, cond.some))) return false;
        continue;
      }
      if ("contains" in cond) {
        const str = String(row[key] || "").toLowerCase();
        if (!str.includes(String(cond.contains).toLowerCase())) return false;
        continue;
      }
      if (!row[key] || !matchesWhere(row[key], cond)) return false;
      continue;
    }
    if (row[key] !== cond) return false;
  }
  return true;
}

function createInMemoryDb() {
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}-${seq++}`;

  const state = {
    users: [] as AnyRecord[],
    units: [] as AnyRecord[],
    stages: [] as AnyRecord[],
    stageVerifiers: [] as AnyRecord[],
    submissions: [] as AnyRecord[],
    verifications: [] as AnyRecord[],
    logs: [] as AnyRecord[],
    notifications: [] as AnyRecord[],
    versions: [] as AnyRecord[],
    submissionUsers: [] as AnyRecord[],
    submissionGroups: [] as AnyRecord[],
    submissionUnits: [] as AnyRecord[],
    attachments: [] as AnyRecord[],
  };

  const hydrateSubmission = (sub: AnyRecord) => {
    const creator = state.users.find((u) => u.id === sub.creator_id) || null;
    const verifications = state.verifications
      .filter((v) => v.submission_id === sub.id)
      .sort((a, b) => a.stage - b.stage)
      .map((v) => ({
        ...v,
        verifier: state.users.find((u) => u.id === v.verifier_id) || null,
      }));
    return {
      ...sub,
      creator,
      verifications,
      units: state.submissionUnits.filter((u) => u.submission_id === sub.id),
      users: state.submissionUsers.filter((u) => u.submission_id === sub.id),
      groups: state.submissionGroups.filter((g) => g.submission_id === sub.id),
      attachments: state.attachments.filter((a) => a.submission_id === sub.id),
      logs: state.logs
        .filter((l) => l.submission_id === sub.id)
        .map((l) => ({
          ...l,
          creator: state.users.find((u) => u.id === l.creator_id) || null,
        })),
      versions: state.versions.filter((v) => v.submission_id === sub.id),
    };
  };

  const hydrateStage = (st: AnyRecord) => ({
    ...st,
    verifiers: state.stageVerifiers
      .filter((sv) => sv.stage_id === st.id)
      .map((sv) => ({
        ...sv,
        user: state.users.find((u) => u.id === sv.user_id) || null,
      })),
  });

  const delegates: Record<string, AnyRecord> = {
    tbm_user: {
      findUnique: async ({ where }: any) =>
        state.users.find((u) => matchesWhere(u, where)) || null,
      findFirst: async ({ where }: any) =>
        state.users.find((u) => matchesWhere(u, where)) || null,
      findMany: async ({ where }: any) =>
        state.users.filter((u) => matchesWhere(u, where)),
    },
    tbm_unit: {
      findFirst: async ({ where }: any) =>
        state.units.find((u) => matchesWhere(u, where)) || null,
      findMany: async ({ where }: any) =>
        state.units.filter((u) => matchesWhere(u, where)),
    },
    tbm_verification_stage: {
      findMany: async () =>
        [...state.stages].sort((a, b) => a.id - b.id).map(hydrateStage),
      findUnique: async ({ where }: any) => {
        const st = state.stages.find((s) => matchesWhere(s, where));
        return st ? hydrateStage(st) : null;
      },
    },
    tbm_verification_stage_verifier: {
      findMany: async ({ where }: any) =>
        state.stageVerifiers.filter((sv) => matchesWhere(sv, where)),
      findFirst: async ({ where }: any) =>
        state.stageVerifiers.find((sv) => matchesWhere(sv, where)) || null,
    },
    tbl_submission: {
      create: async ({ data }: any) => {
        const row: AnyRecord = {
          id: nextId("sub"),
          no: seq,
          current_stage: 1,
          total_stages: 3,
          is_deleted: false,
          created_at: new Date(),
          updated_at: new Date(),
          ...data,
        };
        state.submissions.push(row);
        return row;
      },
      findUnique: async ({ where }: any) => {
        const sub = state.submissions.find((s) => matchesWhere(s, where));
        return sub ? hydrateSubmission(sub) : null;
      },
      findFirst: async ({ where }: any) => {
        const sub = state.submissions.find((s) =>
          matchesWhere(hydrateSubmission(s), where)
        );
        return sub ? hydrateSubmission(sub) : null;
      },
      findMany: async ({ where }: any) =>
        state.submissions
          .map(hydrateSubmission)
          .filter((s) => matchesWhere(s, where)),
      count: async ({ where }: any) =>
        state.submissions
          .map(hydrateSubmission)
          .filter((s) => matchesWhere(s, where)).length,
      update: async ({ where, data }: any) => {
        const sub = state.submissions.find((s) => matchesWhere(s, where));
        if (!sub) throw new Error("Submission not found");
        Object.assign(sub, data, { updated_at: new Date() });
        return hydrateSubmission(sub);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const sub of state.submissions) {
          if (matchesWhere(sub, where)) {
            Object.assign(sub, data, { updated_at: new Date() });
            count += 1;
          }
        }
        return { count };
      },
    },
    tbl_submission_verification: {
      count: async ({ where }: any) =>
        state.verifications.filter((v) => matchesWhere(v, where)).length,
      findFirst: async ({ where }: any) =>
        state.verifications.find((v) => matchesWhere(v, where)) || null,
      findMany: async ({ where }: any) =>
        state.verifications.filter((v) => matchesWhere(v, where)),
      createMany: async ({ data }: any) => {
        for (const item of data) {
          state.verifications.push({
            id: nextId("ver"),
            created_at: new Date(),
            updated_at: new Date(),
            ...item,
          });
        }
        return { count: data.length };
      },
      update: async ({ where, data }: any) => {
        const row = state.verifications.find((v) => matchesWhere(v, where));
        if (!row) throw new Error("Verification row not found");
        Object.assign(row, data, { updated_at: new Date() });
        return row;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const row of state.verifications) {
          if (matchesWhere(row, where)) {
            Object.assign(row, data, { updated_at: new Date() });
            count += 1;
          }
        }
        return { count };
      },
    },
    tbl_submission_log: {
      create: async ({ data }: any) => {
        const row = { id: nextId("log"), created_at: new Date(), ...data };
        state.logs.push(row);
        return row;
      },
    },
    tbl_notification: {
      create: async ({ data }: any) => {
        const row = { id: nextId("notif"), is_read: false, created_at: new Date(), ...data };
        state.notifications.push(row);
        return row;
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          state.notifications.push({
            id: nextId("notif"),
            is_read: false,
            created_at: new Date(),
            ...item,
          });
        }
        return { count: data.length };
      },
    },
    tbl_document_version: {
      findFirst: async ({ where }: any) => {
        const matches = state.versions
          .filter((v) => matchesWhere(v, where))
          .sort((a, b) => b.version_number - a.version_number);
        return matches[0] || null;
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const v of state.versions) {
          if (matchesWhere(v, where)) {
            Object.assign(v, data);
            count += 1;
          }
        }
        return { count };
      },
      create: async ({ data }: any) => {
        const row = { id: nextId("docver"), created_at: new Date(), ...data };
        state.versions.push(row);
        return row;
      },
      findMany: async ({ where }: any) =>
        state.versions.filter((v) => matchesWhere(v, where)),
    },
    tbl_submission_user: {
      deleteMany: async ({ where }: any) => {
        state.submissionUsers = state.submissionUsers.filter((x) => !matchesWhere(x, where));
        return { count: 0 };
      },
      createMany: async ({ data }: any) => {
        state.submissionUsers.push(...data);
        return { count: data.length };
      },
    },
    tbl_submission_group: {
      deleteMany: async ({ where }: any) => {
        state.submissionGroups = state.submissionGroups.filter((x) => !matchesWhere(x, where));
        return { count: 0 };
      },
      createMany: async ({ data }: any) => {
        state.submissionGroups.push(...data);
        return { count: data.length };
      },
    },
    tbl_submission_unit: {
      deleteMany: async ({ where }: any) => {
        state.submissionUnits = state.submissionUnits.filter((x) => !matchesWhere(x, where));
        return { count: 0 };
      },
      createMany: async ({ data }: any) => {
        state.submissionUnits.push(...data);
        return { count: data.length };
      },
    },
    tbl_submission_attachment: {
      deleteMany: async ({ where }: any) => {
        state.attachments = state.attachments.filter((x) => !matchesWhere(x, where));
        return { count: 0 };
      },
      findMany: async ({ where }: any) =>
        state.attachments.filter((x) => matchesWhere(x, where)),
      createMany: async ({ data }: any) => {
        for (const a of data) state.attachments.push({ id: nextId("att"), ...a });
        return { count: data.length };
      },
    },
  };

  return {
    state,
    delegates,
    transaction: async (cb: (tx: AnyRecord) => Promise<any>) => cb(delegates),
  };
}

describe("Strict NEEDS_REPLACEMENT & ReplaceStageVerifier integration", () => {
  const originalProps = new Map<string, any>();
  let db: ReturnType<typeof createInMemoryDb>;

  const patchPrisma = () => {
    db = createInMemoryDb();
    const prismaAny = prisma as AnyRecord;
    const keys = ["$transaction", ...Object.keys(db.delegates)];
    for (const k of keys) {
      if (!originalProps.has(k)) {
        originalProps.set(k, prismaAny[k]);
      }
      prismaAny[k] = k === "$transaction" ? db.transaction : db.delegates[k];
    }
  };

  after(() => {
    const prismaAny = prisma as AnyRecord;
    for (const [k, v] of originalProps.entries()) {
      prismaAny[k] = v;
    }
  });

  beforeEach(() => {
    patchPrisma();
  });

  it("locks Tahap 1 with NEEDS_REPLACEMENT when creator is sole verifier, blocks VerifySubmission, then unlocks via Admin ReplaceStageVerifier", async () => {
    const adminUser = {
      id: "admin-1",
      nip: "admin",
      nama: "Super Admin",
      email: "admin@polibatam.ac.id",
      is_admin: true,
      role: USER_ROLE.ADMIN,
      is_deleted: false,
      is_active: true,
    };
    const soleStage1Verifier = {
      id: "ver1",
      nip: "198001012005",
      nama: "Ahmad Fauzi",
      email: "ahmad@polibatam.ac.id",
      is_admin: false,
      role: USER_ROLE.VERIFIKATOR,
      unit: "Teknik Informatika",
      is_deleted: false,
      is_active: true,
    };
    const replacementUser = {
      id: "rep-1",
      nip: "198501012010",
      nama: "Pengganti Tahap 1",
      email: "pengganti1@polibatam.ac.id",
      is_admin: false,
      role: USER_ROLE.VERIFIKATOR,
      unit: "Teknik Informatika",
      is_deleted: false,
      is_active: true,
    };
    const stage2Verifier = {
      id: "ver2",
      nip: "staff",
      nama: "Siti Rahmawati",
      email: "siti@polibatam.ac.id",
      is_admin: false,
      role: USER_ROLE.STAFF_TU,
      is_deleted: false,
      is_active: true,
    };
    const stage3Verifier = {
      id: "ver3",
      nip: "direktur",
      nama: "Direktur Polibatam",
      email: "direktur@polibatam.ac.id",
      is_admin: false,
      role: USER_ROLE.PIMPINAN,
      is_deleted: false,
      is_active: true,
    };

    db.state.users.push(
      adminUser,
      soleStage1Verifier,
      replacementUser,
      stage2Verifier,
      stage3Verifier
    );
    db.state.stages.push(
      { id: 1, name: "Verifikasi Kepala Unit", is_by_unit: true },
      { id: 2, name: "Verifikasi Bagian Umum", is_by_unit: false },
      { id: 3, name: "Pengesahan Direktur", is_by_unit: false }
    );
    db.state.stageVerifiers.push(
      { stage_id: 1, user_id: soleStage1Verifier.id },
      { stage_id: 2, user_id: stage2Verifier.id },
      { stage_id: 3, user_id: stage3Verifier.id }
    );

    const created = await submissionRepository.Store({
      data: {
        title: "SK Panitia Pengujian Ketat",
        type: "SK Non-Honor",
        status: "POSTED",
        list_consider: [],
        list_observe: [],
        list_decide: [],
        is_attachment: false,
        attachments: [],
        groups: [],
        users: [],
        units: [],
      },
      creator: soleStage1Verifier as any,
    });

    const stage1Row = db.state.verifications.find(
      (v) => v.submission_id === created.id && v.stage === 1
    );
    const stage2Row = db.state.verifications.find(
      (v) => v.submission_id === created.id && v.stage === 2
    );
    assert.equal(stage1Row?.status, "NEEDS_REPLACEMENT");
    assert.equal(stage2Row?.status, "PENDING");
    assert.equal(stage2Row?.verifier_id, stage2Verifier.id);

    // Admin notified for replacement
    assert.ok(
      db.state.notifications.some(
        (n) => n.user_id === adminUser.id && n.link === `/submission/${created.id}`
      )
    );

    // Admin sees NEEDS_REPLACEMENT in GetApprovals, creator does not
    const adminApprovals = await verificationRepository.GetApprovals({
      stage: 1,
      user: adminUser,
    });
    assert.equal(adminApprovals.rows.length, 1);
    assert.equal(adminApprovals.rows[0].needs_replacement, true);
    assert.equal(adminApprovals.rows[0].verification_steps[0].needs_replacement, true);
    assert.equal(adminApprovals.rows[0].verifications[0].candidate_verifiers.length, 0);

    // VerifySubmission is strictly blocked while NEEDS_REPLACEMENT (even by Admin)
    await assert.rejects(
      () =>
        submissionRepository.VerifySubmission({
          submission_id: created.id,
          action: "APPROVE",
          expected_stage: 1,
          user: adminUser as any,
        }),
      /verifikator pengganti/i
    );

    // Appointing creator as replacement is forbidden
    await assert.rejects(
      () =>
        submissionRepository.ReplaceStageVerifier({
          submission_id: created.id,
          stage: 1,
          verifier_id: soleStage1Verifier.id,
          actor: adminUser as any,
        }),
      /pengusul tidak boleh/i
    );

    // Admin replaces Stage 1 verifier with replacementUser
    await submissionRepository.ReplaceStageVerifier({
      submission_id: created.id,
      stage: 1,
      verifier_id: replacementUser.id,
      actor: adminUser as any,
    });

    assert.equal(stage1Row?.verifier_id, replacementUser.id);
    assert.equal(stage1Row?.status, "PENDING");

    // Creator still blocked from approving own submission
    await assert.rejects(
      () =>
        submissionRepository.VerifySubmission({
          submission_id: created.id,
          action: "APPROVE",
          expected_stage: 1,
          user: soleStage1Verifier as any,
        }),
      /buat sendiri/i
    );

    // Replacement verifier sees submission in Tahap 1 approvals and approves cleanly
    const repApprovals = await verificationRepository.GetApprovals({
      stage: 1,
      user: replacementUser,
    });
    assert.equal(repApprovals.rows.length, 1);
    assert.equal(repApprovals.rows[0].needs_replacement, false);

    const updated = await submissionRepository.VerifySubmission({
      submission_id: created.id,
      action: "APPROVE",
      expected_stage: 1,
      user: replacementUser as any,
    });
    assert.equal(updated?.current_stage, 2);
    assert.equal(stage1Row?.status, "APPROVED");
  });

  it("blocks Admin from approving their own submission and preserves replacement & NEEDS_REPLACEMENT across revision resubmit", async () => {
    const adminCreator = {
      id: "admin-self",
      nip: "admin",
      nama: "Admin Pengusul",
      email: "admin@polibatam.ac.id",
      is_admin: true,
      role: USER_ROLE.ADMIN,
      is_deleted: false,
      is_active: true,
    };
    const ver1 = {
      id: "ver1",
      nip: "198001012005",
      nama: "Ahmad",
      email: "ahmad@polibatam.ac.id",
      is_admin: false,
      role: USER_ROLE.VERIFIKATOR,
      is_deleted: false,
      is_active: true,
    };
    const ver2 = {
      id: "ver2",
      nip: "staff",
      nama: "Siti",
      email: "siti@polibatam.ac.id",
      is_admin: false,
      role: USER_ROLE.STAFF_TU,
      is_deleted: false,
      is_active: true,
    };
    const ver3 = {
      id: "ver3",
      nip: "direktur",
      nama: "Direktur",
      email: "direktur@polibatam.ac.id",
      is_admin: false,
      role: USER_ROLE.PIMPINAN,
      is_deleted: false,
      is_active: true,
    };

    db.state.users.push(adminCreator, ver1, ver2, ver3);
    db.state.stages.push(
      { id: 1, name: "Tahap 1", is_by_unit: false },
      { id: 2, name: "Tahap 2", is_by_unit: false },
      { id: 3, name: "Tahap 3", is_by_unit: false }
    );
    db.state.stageVerifiers.push(
      { stage_id: 1, user_id: ver1.id },
      { stage_id: 2, user_id: ver2.id },
      { stage_id: 3, user_id: ver3.id }
    );

    const created = await submissionRepository.Store({
      data: {
        title: "Surat Milik Admin",
        type: "SK Honor",
        status: "POSTED",
        list_consider: [],
        list_observe: [],
        list_decide: [],
        is_attachment: false,
        attachments: [],
        groups: [],
        users: [],
        units: [],
      },
      creator: adminCreator as any,
    });

    // Even Admin cannot approve their own submission
    await assert.rejects(
      () =>
        submissionRepository.VerifySubmission({
          submission_id: created.id,
          action: "APPROVE",
          expected_stage: 1,
          user: adminCreator as any,
        }),
      /buat sendiri/i
    );

    // Stage 1 asks for revision, then creator resubmits -> Stage 1 stays PENDING for ver1
    await submissionRepository.VerifySubmission({
      submission_id: created.id,
      action: "REVISION",
      remarks: "Perbaiki lampiran",
      expected_stage: 1,
      user: ver1 as any,
    });

    await submissionRepository.Update({
      submission_id: created.id,
      data: {
        title: "Surat Milik Admin v2",
        type: "SK Honor",
        status: "POSTED",
        list_consider: [],
        list_observe: [],
        list_decide: [],
        is_attachment: false,
        attachments: [],
        groups: [],
        users: [],
        units: [],
      },
      modifier: adminCreator as any,
    });

    const stage1AfterResubmit = db.state.verifications.find(
      (v) => v.submission_id === created.id && v.stage === 1
    );
    assert.equal(stage1AfterResubmit?.status, "PENDING");
    assert.equal(stage1AfterResubmit?.verifier_id, ver1.id);
  });
});
