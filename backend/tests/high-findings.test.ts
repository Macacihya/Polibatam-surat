import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import prisma from "../lib/prisma";
import { SubmissionSchema } from "../app/submission/submission.Schema";
import SubmissionController from "../app/submission/submission.Controller";
import SubmissionRepository from "../app/submission/submission.Repository";
import { canAccessRepositoryFile } from "../middlewares/repository-auth";
import { USER_ROLE } from "../constants";

function makeRes() {
  const out = { statusCode: 200, body: null as any };
  const res: any = {
    locals: {},
    status(code: number) {
      out.statusCode = code;
      return this;
    },
    json(payload: any) {
      out.body = payload;
      return this;
    },
  };
  return { res, out };
}

describe("High security findings #1-#6 regression tests", () => {
  it("#1 rejects client status other than DRAFT/POSTED and blocks invalid server transitions", async () => {
    assert.throws(() =>
      SubmissionSchema.parse({ title: "T", type: "SK Honor", status: "APPROVED" })
    );
    assert.throws(() =>
      SubmissionSchema.parse({ title: "T", type: "SK Honor", status: "PUBLISHED" })
    );
    assert.equal(
      SubmissionSchema.parse({ title: "T", type: "SK Honor", status: "DRAFT" }).status,
      "DRAFT"
    );

    const origFetchById = SubmissionRepository.FetchById;
    (SubmissionRepository as any).FetchById = async () => ({
      id: "sub-1",
      creator_id: "pegawai-1",
      status: "REVISION",
      filepath: "",
      filepath_attachment: "",
      attachments: [],
    });
    const { res, out } = makeRes();
    try {
      await SubmissionController.Edit(
        {
          params: { id: "sub-1" },
          body: { title: "T", type: "SK Honor", status: "PUBLISHED" },
          cookies: { user: { id: "pegawai-1", role: USER_ROLE.PEGAWAI, is_admin: false } },
        } as any,
        res
      );
      assert.equal(out.statusCode, 403);
    } finally {
      (SubmissionRepository as any).FetchById = origFetchById;
    }
  });

  it("#2 rejects foreign filepath and attachments supplied in submission body", async () => {
    const origSubFindFirst = prisma.tbl_submission.findFirst;
    const origTplFindMany = prisma.tbm_template.findMany;
    (prisma.tbl_submission as any).findFirst = async () => ({
      creator_id: "other-user",
    });
    (prisma.tbm_template as any).findMany = async () => [];

    const attacker = { id: "pegawai-1", role: USER_ROLE.PEGAWAI, is_admin: false };
    try {
      const r1 = makeRes();
      await SubmissionController.Create(
        {
          body: {
            title: "Steal",
            type: "SK Honor",
            status: "DRAFT",
            filepath: "draft-other-user-999.docx",
          },
          cookies: { user: attacker },
        } as any,
        r1.res
      );
      assert.equal(r1.out.statusCode, 403);

      const r2 = makeRes();
      await SubmissionController.Create(
        {
          body: {
            title: "Steal att",
            type: "SK Honor",
            status: "DRAFT",
            attachments: [{ filepath: "SK-secret-other.pdf" }],
          },
          cookies: { user: attacker },
        } as any,
        r2.res
      );
      assert.equal(r2.out.statusCode, 403);
    } finally {
      (prisma.tbl_submission as any).findFirst = origSubFindFirst;
      (prisma.tbm_template as any).findMany = origTplFindMany;
    }
  });

  it("#3 blocks foreign base_filepath in SaveDraftDocument while allowing active template", async () => {
    const origSubFindFirst = prisma.tbl_submission.findFirst;
    const origTplFindMany = prisma.tbm_template.findMany;
    const publicDir = path.resolve(process.cwd(), "public");
    const createdFiles: string[] = [];

    const user = { id: "pegawai-1", role: USER_ROLE.PEGAWAI, is_admin: false };
    try {
      // Foreign draft -> 403
      (prisma.tbl_submission as any).findFirst = async () => ({
        creator_id: "other-user",
      });
      (prisma.tbm_template as any).findMany = async () => [];
      const denied = makeRes();
      await SubmissionController.SaveDraftDocument(
        {
          body: { html: "<p>x</p>", base_filepath: "draft-other-user-123.docx" },
          cookies: { user },
        } as any,
        denied.res
      );
      assert.equal(denied.out.statusCode, 403);

      // Active template -> 200
      (prisma.tbl_submission as any).findFirst = async () => null;
      (prisma.tbm_template as any).findMany = async () => [
        { filepath: "templates/submission-approved-template.docx" },
      ];
      const allowed = makeRes();
      await SubmissionController.SaveDraftDocument(
        {
          body: {
            html: "<p>Isi surat</p>",
            base_filepath: "templates/submission-approved-template.docx",
          },
          cookies: { user },
        } as any,
        allowed.res
      );
      assert.equal(allowed.out.statusCode, 200);
      const savedUrl = String(allowed.out.body?.data?.filepath || "");
      const savedName = path.basename(savedUrl);
      createdFiles.push(path.join(publicDir, savedName));
      assert.match(savedName, /^draft-pegawai-1-\d+\.docx$/);
    } finally {
      (prisma.tbl_submission as any).findFirst = origSubFindFirst;
      (prisma.tbm_template as any).findMany = origTplFindMany;
      for (const f of createdFiles) {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
    }
  });

  it("#4 requires APPROVED status and all stages APPROVED for Publish and UpdateStatus", async () => {
    const origSubFindFirst = prisma.tbl_submission.findFirst;
    const origTx = prisma.$transaction;
    const unapprovedSubmission = {
      id: "sub-unapproved",
      status: "POSTED",
      total_stages: 3,
      users: [],
      groups: [],
      units: [],
      verifications: [
        { stage: 1, status: "APPROVED" },
        { stage: 2, status: "PENDING" },
        { stage: 3, status: "PENDING" },
      ],
    };
    (prisma.tbl_submission as any).findFirst = async () => unapprovedSubmission;
    (prisma as any).$transaction = async (cb: any) =>
      cb({
        tbl_submission: {
          findFirst: async () => unapprovedSubmission,
          update: async () => {
            throw new Error("should not update");
          },
        },
      });

    try {
      await assert.rejects(
        () =>
          SubmissionRepository.Publish({
            submission_id: "sub-unapproved",
            data: {
              title: "SK",
              date: new Date(),
              filepath: "",
              groups: [],
              users: [],
              units: [],
            },
            creator: { id: "admin-1", nip: "admin", nama: "Admin", is_admin: true } as any,
          }),
        /APPROVED/i
      );

      await assert.rejects(
        () =>
          SubmissionRepository.UpdateStatus({
            submission_id: "sub-unapproved",
            status: "PUBLISHED",
          }),
        /APPROVED/i
      );

      await assert.rejects(
        () =>
          SubmissionRepository.UpdateStatus({
            submission_id: "sub-unapproved",
            status: "APPROVED",
          }),
        /APPROVED/i
      );
    } finally {
      (prisma.tbl_submission as any).findFirst = origSubFindFirst;
      (prisma as any).$transaction = origTx;
    }
  });

  it("#5 restricts VerifySubmission strictly to assigned verifier_id (even Admin must replace first)", async () => {
    const origTx = prisma.$transaction;
    const sub = {
      id: "sub-v",
      creator_id: "creator-1",
      status: "POSTED",
      current_stage: 1,
      total_stages: 1,
      verifications: [
        {
          id: "ver-1",
          stage: 1,
          verifier_id: "assigned-user",
          verifier: { id: "assigned-user", nip: "111" },
          status: "PENDING",
        },
      ],
      creator: { id: "creator-1", unit: "TI" },
    };
    (prisma as any).$transaction = async (cb: any) =>
      cb({
        tbl_submission: { findFirst: async () => sub },
        tbm_verification_stage: {
          findUnique: async () => ({
            id: 1,
            is_by_unit: false,
            verifiers: [
              { user_id: "assigned-user" },
              { user_id: "other-stage-verifier" },
            ],
          }),
        },
      });

    try {
      // Other verifier registered on same stage -> rejected
      await assert.rejects(
        () =>
          SubmissionRepository.VerifySubmission({
            submission_id: "sub-v",
            action: "APPROVE",
            expected_stage: 1,
            user: {
              id: "other-stage-verifier",
              nip: "222",
              is_admin: false,
              role: USER_ROLE.VERIFIKATOR,
            } as any,
          }),
        /ganti verifikator/i
      );

      // Admin who is not verifier_id -> rejected until ReplaceStageVerifier
      await assert.rejects(
        () =>
          SubmissionRepository.VerifySubmission({
            submission_id: "sub-v",
            action: "APPROVE",
            expected_stage: 1,
            user: {
              id: "admin-1",
              nip: "admin",
              is_admin: true,
              role: USER_ROLE.ADMIN,
            } as any,
          }),
        /ganti verifikator/i
      );
    } finally {
      (prisma as any).$transaction = origTx;
    }
  });

  it("#6 hides other users DRAFT from everyone and blocks unrelated stage verifiers from reading POSTED", async () => {
    const origFetchById = SubmissionRepository.FetchById;
    const origGroupFindFirst = prisma.tbm_group_user.findFirst;
    (prisma.tbm_group_user as any).findFirst = async () => null;

    try {
      // DRAFT of creator-1 hidden from Admin, Staff TU, Pimpinan, Verifikator
      (SubmissionRepository as any).FetchById = async () => ({
        id: "sub-draft",
        creator_id: "creator-1",
        status: "DRAFT",
        users: [],
        groups: [],
        units: [],
        verifications: [],
      });

      const ownerDraft = await SubmissionRepository.checkUserAccess("sub-draft", {
        id: "creator-1",
        role: USER_ROLE.PEGAWAI,
        is_admin: false,
      } as any);
      assert.equal(ownerDraft.status, "ok");

      for (const viewer of [
        { id: "admin-1", role: USER_ROLE.ADMIN, is_admin: true },
        { id: "tu-1", role: USER_ROLE.STAFF_TU, is_admin: false },
        { id: "ver-1", role: USER_ROLE.VERIFIKATOR, is_admin: false },
      ]) {
        const res = await SubmissionRepository.checkUserAccess("sub-draft", viewer as any);
        assert.equal(res.status, "forbidden");
      }

      // POSTED submission unrelated to ver-global -> forbidden (no global stage verifier bypass)
      (SubmissionRepository as any).FetchById = async () => ({
        id: "sub-posted",
        creator_id: "creator-1",
        status: "POSTED",
        users: [],
        groups: [],
        units: [],
        verifications: [
          { verifier_id: "assigned-1", verifier: { nip: "111" } },
        ],
      });
      const unrelated = await SubmissionRepository.checkUserAccess("sub-posted", {
        id: "ver-global",
        nip: "999",
        role: USER_ROLE.VERIFIKATOR,
        is_admin: false,
      } as any);
      assert.equal(unrelated.status, "forbidden");
    } finally {
      (SubmissionRepository as any).FetchById = origFetchById;
      (prisma.tbm_group_user as any).findFirst = origGroupFindFirst;
    }
  });

  it("FR-09 allows direct user, unit, and group recipients to open a POSTED submission", async () => {
    const origFetchById = SubmissionRepository.FetchById;
    const origGroupFindFirst = prisma.tbm_group_user.findFirst;
    (SubmissionRepository as any).FetchById = async () => ({
      id: "sub-fr09",
      creator_id: "creator-1",
      status: "POSTED",
      users: [{ user_id: "direct-u" }],
      units: [{ unit_name: "Jurusan TI" }],
      groups: [{ group_id: "grp-1" }],
      verifications: [],
    });
    (prisma.tbm_group_user as any).findFirst = async ({ where }: any) =>
      where?.user_id === "group-u" && where?.group_id?.in?.includes("grp-1")
        ? { id: "gm-1" }
        : null;

    try {
      const direct = await SubmissionRepository.checkUserAccess("sub-fr09", {
        id: "direct-u",
        unit: "Lainnya",
        role: USER_ROLE.PEGAWAI,
        is_admin: false,
      } as any);
      assert.equal(direct.status, "ok");

      const byUnit = await SubmissionRepository.checkUserAccess("sub-fr09", {
        id: "unit-u",
        unit: "Jurusan TI",
        role: USER_ROLE.PEGAWAI,
        is_admin: false,
      } as any);
      assert.equal(byUnit.status, "ok");

      const byGroup = await SubmissionRepository.checkUserAccess("sub-fr09", {
        id: "group-u",
        unit: "Lainnya",
        role: USER_ROLE.PEGAWAI,
        is_admin: false,
      } as any);
      assert.equal(byGroup.status, "ok");

      const stranger = await SubmissionRepository.checkUserAccess("sub-fr09", {
        id: "stranger-u",
        unit: "Lainnya",
        role: USER_ROLE.PEGAWAI,
        is_admin: false,
      } as any);
      assert.equal(stranger.status, "forbidden");
    } finally {
      (SubmissionRepository as any).FetchById = origFetchById;
      (prisma.tbm_group_user as any).findFirst = origGroupFindFirst;
    }
  });

  it("blocks Admin from opening another user's draft file in /repository", async () => {
    const origSubFindMany = prisma.tbl_submission.findMany;
    const origAttFindMany = prisma.tbl_submission_attachment.findMany;
    const origVerFindMany = prisma.tbl_document_version.findMany;
    const admin = { id: "admin-1", role: USER_ROLE.ADMIN, is_admin: true } as any;

    try {
      // Unsaved draft owned by another user -> denied even for Admin
      (prisma.tbl_submission as any).findMany = async () => [];
      (prisma.tbl_submission_attachment as any).findMany = async () => [];
      (prisma.tbl_document_version as any).findMany = async () => [];
      assert.equal(
        await canAccessRepositoryFile("draft-dosen-123456.docx", admin),
        false
      );

      // Saved DRAFT-only submission owned by another user -> denied even for Admin
      (prisma.tbl_submission as any).findMany = async () => [
        { creator_id: "dosen", status: "DRAFT", filepath: "legacy-draft.docx", filepath_attachment: null },
      ];
      assert.equal(
        await canAccessRepositoryFile("legacy-draft.docx", admin),
        false
      );

      // Draft attachment owned by another user -> denied even for Admin
      (prisma.tbl_submission as any).findMany = async () => [];
      (prisma.tbl_submission_attachment as any).findMany = async () => [
        {
          filepath: "123456-att.pdf",
          submission: { creator_id: "dosen", status: "DRAFT", is_deleted: false },
        },
      ];
      assert.equal(
        await canAccessRepositoryFile("123456-att.pdf", admin),
        false
      );

      // Draft document_version owned by another user -> denied even for Admin
      (prisma.tbl_submission as any).findMany = async () => [];
      (prisma.tbl_submission_attachment as any).findMany = async () => [];
      (prisma.tbl_document_version as any).findMany = async () => [
        {
          filepath: "legacy-ver-draft.docx",
          submission: { creator_id: "dosen", status: "DRAFT", is_deleted: false },
        },
      ];
      assert.equal(
        await canAccessRepositoryFile("legacy-ver-draft.docx", admin),
        false
      );

      // POSTED submission file -> allowed for Admin
      (prisma.tbl_submission as any).findMany = async () => [
        { creator_id: "dosen", status: "POSTED", filepath: "draft-dosen-999.docx", filepath_attachment: null },
      ];
      (prisma.tbl_submission_attachment as any).findMany = async () => [];
      (prisma.tbl_document_version as any).findMany = async () => [];
      assert.equal(
        await canAccessRepositoryFile("draft-dosen-999.docx", admin),
        true
      );
    } finally {
      (prisma.tbl_submission as any).findMany = origSubFindMany;
      (prisma.tbl_submission_attachment as any).findMany = origAttFindMany;
      (prisma.tbl_document_version as any).findMany = origVerFindMany;
    }
  });
});
