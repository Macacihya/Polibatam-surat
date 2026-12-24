import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import prisma from "../lib/prisma";
import DashboardRepository from "../app/dashboard/dashboard.Repository";
import { DocxTemplateService } from "../utils/docxtemplater";
import { isAllowedCorsOrigin } from "../lib/server";
import { USER_ROLE } from "../constants";

describe("Low security findings regression tests", () => {
  it("L1 scopes dashboard bar and donut charts for non-admin while keeping admin unscoped", async () => {
    const origTx = prisma.$transaction;
    const capturedWheres: any[] = [];
    (prisma as any).$transaction = async (cb: any) =>
      cb({
        tbl_submission: {
          findMany: async ({ where }: any) => {
            capturedWheres.push(where);
            return [];
          },
        },
      });

    try {
      const pegawai = {
        id: "pegawai-1",
        unit: "Jurusan TI",
        role: USER_ROLE.PEGAWAI,
        is_admin: false,
      } as any;
      const admin = {
        id: "admin-1",
        role: USER_ROLE.ADMIN,
        is_admin: true,
      } as any;

      await DashboardRepository.fetchSubmissionByStatusBarChart({ year: 2026, user: pegawai });
      await DashboardRepository.fetchSubmissionByStatusDonutChart({ type: "YEAR", year: 2026, user: pegawai });
      await DashboardRepository.fetchSubmissionByStatusBarChart({ year: 2026, user: admin });
      await DashboardRepository.fetchSubmissionByStatusDonutChart({ type: "YEAR", year: 2026, user: admin });

      assert.ok(Array.isArray(capturedWheres[0].OR), "bar chart must be scoped for PEGAWAI");
      assert.ok(Array.isArray(capturedWheres[1].OR), "donut chart must be scoped for PEGAWAI");
      assert.equal(capturedWheres[2].OR, undefined, "bar chart stays unscoped for ADMIN");
      assert.equal(capturedWheres[3].OR, undefined, "donut chart stays unscoped for ADMIN");
    } finally {
      (prisma as any).$transaction = origTx;
    }
  });

  it("L2 includes submissionId in generated SK .docx filenames to prevent overwrites", async () => {
    const publicDir = path.resolve(process.cwd(), "public");
    const created: string[] = [];
    try {
      const f1 = await DocxTemplateService.submissionApproved({
        title: "SK Sama",
        list_consider: [],
        list_observe: [],
        list_decide: [],
        date: "23 Desember 2026",
        submissionId: "sub-alpha",
      });
      created.push(path.join(publicDir, f1));
      const f2 = await DocxTemplateService.submissionApproved({
        title: "SK Sama",
        list_consider: [],
        list_observe: [],
        list_decide: [],
        date: "23 Desember 2026",
        submissionId: "sub-beta",
      });
      created.push(path.join(publicDir, f2));

      assert.notEqual(f1, f2);
      assert.match(f1, /sub-alpha\.docx$/);
      assert.match(f2, /sub-beta\.docx$/);
      assert.equal(fs.existsSync(created[0]), true);
      assert.equal(fs.existsSync(created[1]), true);
    } finally {
      for (const f of created) {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
    }
  });

  it("L3 allows only configured FRONTEND_URL origin(s) for CORS", () => {
    const allowed = "https://sepakat.polibatam.ac.id/";
    assert.equal(isAllowedCorsOrigin(undefined, allowed), true);
    assert.equal(isAllowedCorsOrigin("https://sepakat.polibatam.ac.id", allowed), true);
    assert.equal(isAllowedCorsOrigin("https://sepakat.polibatam.ac.id/", allowed), true);
    assert.equal(isAllowedCorsOrigin("https://evil.example", allowed), false);
    assert.equal(isAllowedCorsOrigin("http://localhost:5173", allowed), false);
  });
});
