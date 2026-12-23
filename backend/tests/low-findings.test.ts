import { describe, it } from "node:test";
import assert from "node:assert/strict";
import prisma from "../lib/prisma";
import DashboardRepository from "../app/dashboard/dashboard.Repository";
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
});
