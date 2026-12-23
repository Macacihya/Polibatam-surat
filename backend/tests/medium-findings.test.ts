import { describe, it } from "node:test";
import assert from "node:assert/strict";
import prisma from "../lib/prisma";
import UserController from "../app/user/user.Controller";
import UserRepository from "../app/user/user.Repository";
import DocumentRepository from "../app/document/document.Repository";
import { ErrorResponse } from "../utils/api-response";
import { z } from "zod";
import { USER_ROLE } from "../constants";

function makeRes() {
  const out = { statusCode: 200, body: null as any };
  const res: any = {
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

describe("Medium security findings regression tests", () => {
  it("M1 restricts GET /user, GET /user/:id, and document unique_users to public fields for non-admin", async () => {
    const fullUser = {
      id: "u-2",
      nip: "19900101",
      nama: "Pegawai Dua",
      unit: "TI",
      staff: "Dosen",
      email: "rahasia@polibatam.ac.id",
      agama: "Islam",
      sex: "L",
      tte_link: "https://tte.example/private",
      role: USER_ROLE.PEGAWAI,
      is_admin: false,
    };
    const pegawai = { id: "u-1", nip: "111", role: USER_ROLE.PEGAWAI, is_admin: false };

    const origFetchUser = UserRepository.FetchUser;
    const origFetchByNip = UserRepository.FetchUserByNIP;
    const origDocFetchById = DocumentRepository.fetchById;
    const origCanAccess = DocumentRepository.canAccessDocument;
    let capturedPublicOnly: boolean | undefined;

    (UserRepository as any).FetchUser = async (opts: any) => {
      capturedPublicOnly = opts.publicOnly;
      return { data: [{ id: "u-2", nip: "19900101", nama: "Pegawai Dua", unit: "TI", staff: "Dosen" }], pagination: {} };
    };
    (UserRepository as any).FetchUserByNIP = async () => fullUser;
    (DocumentRepository as any).fetchById = async () => ({
      id: "doc-1",
      creator_id: "u-1",
      submission_id: null,
      users: [{ user_id: "u-2", user: fullUser }],
      groups: [{ group: { users: [{ user_id: "u-2", user: fullUser }] } }],
      units: [],
      unique_users: [fullUser],
    });
    (DocumentRepository as any).canAccessDocument = async () => true;

    try {
      const rList = makeRes();
      await UserController.GetUser({ query: {}, cookies: { user: pegawai } } as any, rList.res);
      assert.equal(capturedPublicOnly, true);

      const rOther = makeRes();
      await UserController.GetUserByNIP({ params: { id: "19900101" }, cookies: { user: pegawai } } as any, rOther.res);
      assert.deepEqual(Object.keys(rOther.out.body.data).sort(), ["id", "nama", "nip", "staff", "unit"]);

      // Own profile stays complete
      const rSelf = makeRes();
      await UserController.GetUserByNIP({ params: { id: "19900101" }, cookies: { user: fullUser } } as any, rSelf.res);
      assert.equal(rSelf.out.body.data.email, "rahasia@polibatam.ac.id");

      const docRes = await DocumentRepository.fetchAuthorizedById("doc-1", pegawai as any);
      assert.equal(docRes.status, "ok");
      assert.deepEqual(Object.keys(docRes.data!.unique_users[0]).sort(), ["id", "nama", "nip", "staff", "unit"]);
      assert.deepEqual(Object.keys(docRes.data!.users[0].user).sort(), ["id", "nama", "nip", "staff", "unit"]);
    } finally {
      (UserRepository as any).FetchUser = origFetchUser;
      (UserRepository as any).FetchUserByNIP = origFetchByNip;
      (DocumentRepository as any).fetchById = origDocFetchById;
      (DocumentRepository as any).canAccessDocument = origCanAccess;
    }
  });

  it("M2 ErrorResponse omits raw error objects and preserves clear validation/business messages", () => {
    const rBiz = makeRes();
    ErrorResponse({ res: rBiz.res, error: new Error("Catatan wajib diisi.") });
    assert.equal(rBiz.out.statusCode, 400);
    assert.equal(rBiz.out.body.message, "Catatan wajib diisi.");
    assert.equal(rBiz.out.body.data, undefined);

    const parsed = z.object({ title: z.string().min(1, "Judul wajib diisi") }).safeParse({ title: "" });
    assert.equal(parsed.success, false);
    const rZod = makeRes();
    ErrorResponse({ res: rZod.res, error: parsed.error });
    assert.equal(rZod.out.statusCode, 400);
    assert.equal(rZod.out.body.message, "Judul wajib diisi");
    assert.equal(rZod.out.body.data, undefined);

    const prismaErr = new Error("SELECT * FROM secret_table failed");
    prismaErr.name = "PrismaClientKnownRequestError";
    const rPrisma = makeRes();
    ErrorResponse({ res: rPrisma.res, error: prismaErr });
    assert.equal(rPrisma.out.statusCode, 400);
    assert.equal(rPrisma.out.body.data, undefined);
    assert.doesNotMatch(rPrisma.out.body.message, /secret_table/i);
  });
});
