import { describe, it } from "node:test";
import assert from "node:assert/strict";
import prisma from "../lib/prisma";
import { RegulationSchema } from "../app/regulation/regulation.Schema";
import { RegulationRepository } from "../app/regulation/regulation.Repository";
import { canAccessRepositoryFile } from "../middlewares/repository-auth";

describe("Regulation PDF support & repository access", () => {
  it("parses optional filepath and remove_file flag in RegulationSchema", () => {
    const basic = RegulationSchema.parse({ title: "UU No 12 Tahun 2012" });
    assert.equal(basic.title, "UU No 12 Tahun 2012");
    assert.equal(basic.filepath, undefined);

    const withFile = RegulationSchema.parse({
      title: "Permendikbudristek No 53",
      filepath: "1798000001.pdf",
      remove_file: "false",
    });
    assert.equal(withFile.filepath, "1798000001.pdf");
    assert.equal(withFile.remove_file, false);

    const removed = RegulationSchema.parse({
      title: "Permendikbudristek No 53",
      remove_file: "true",
    });
    assert.equal(removed.remove_file, true);
  });

  it("preserves existing filepath on update when omitted and clears it when remove_file is true", async () => {
    const origTx = prisma.$transaction;
    const capturedUpdates: any[] = [];
    (prisma as any).$transaction = async (cb: any) =>
      cb({
        tbm_regulation: {
          update: async ({ data }: any) => {
            capturedUpdates.push(data);
            return data;
          },
        },
      });

    const modifier = { id: "admin-1" } as any;
    try {
      await RegulationRepository.update({
        id: "reg-1",
        data: { title: "Judul Baru" },
        modifier,
      });
      assert.equal("filepath" in capturedUpdates[0], false);

      await RegulationRepository.update({
        id: "reg-1",
        data: { title: "Judul Baru", remove_file: true },
        modifier,
      });
      assert.equal(capturedUpdates[1].filepath, null);

      await RegulationRepository.update({
        id: "reg-1",
        data: { title: "Judul Baru", filepath: "1798000002.pdf", remove_file: false },
        modifier,
      });
      assert.equal(capturedUpdates[2].filepath, "1798000002.pdf");
    } finally {
      (prisma as any).$transaction = origTx;
    }
  });

  it("allows authenticated non-admin users to read active regulation PDF files in /repository", async () => {
    const origFindDocs = prisma.tbl_document.findMany;
    const origFindSubs = prisma.tbl_submission.findMany;
    const origFindAtts = prisma.tbl_submission_attachment.findMany;
    const origFindVers = prisma.tbl_document_version.findMany;
    const origFindTpls = prisma.tbm_template.findMany;
    const origFindUsers = prisma.tbm_user.findMany;
    const origFindRegs = prisma.tbm_regulation.findMany;

    (prisma.tbl_document as any).findMany = async () => [];
    (prisma.tbl_submission as any).findMany = async () => [];
    (prisma.tbl_submission_attachment as any).findMany = async () => [];
    (prisma.tbl_document_version as any).findMany = async () => [];
    (prisma.tbm_template as any).findMany = async () => [];
    (prisma.tbm_user as any).findMany = async () => [];
    (prisma.tbm_regulation as any).findMany = async () => [
      { filepath: "1798000003.pdf" },
    ];

    try {
      const allowed = await canAccessRepositoryFile("1798000003.pdf", {
        id: "pegawai-1",
        role: "PEGAWAI",
        is_admin: false,
      } as any);
      assert.equal(allowed, true);
    } finally {
      (prisma.tbl_document as any).findMany = origFindDocs;
      (prisma.tbl_submission as any).findMany = origFindSubs;
      (prisma.tbl_submission_attachment as any).findMany = origFindAtts;
      (prisma.tbl_document_version as any).findMany = origFindVers;
      (prisma.tbm_template as any).findMany = origFindTpls;
      (prisma.tbm_user as any).findMany = origFindUsers;
      (prisma.tbm_regulation as any).findMany = origFindRegs;
    }
  });
});
