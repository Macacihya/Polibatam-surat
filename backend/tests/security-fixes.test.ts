import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { ENV, isAdminUser } from "../constants";
import { DecryptToken, EncryptToken } from "../utils/jwt";
import { UploadDocument } from "../utils/multer";
import { ErrorHandler } from "../middlewares/error-handler";
import { RequireAdmin } from "../middlewares/auth";
import SubmissionRoute from "../app/submission/submission.Route";
import SubmissionController from "../app/submission/submission.Controller";
import AuthController from "../app/auth/auth.Controller";
import UserController from "../app/user/user.Controller";
import { UnitController } from "../app/unit/unit.Controller";
import { UnitRepository } from "../app/unit/unit.Repository";
import UserRepository from "../app/user/user.Repository";
import VerificationRepository from "../app/verification/verification.Repository";
import { VerifyAuthToken } from "../middlewares/auth";
import { Polibatam } from "../lib/polibatam";
import prisma from "../lib/prisma";
import { polibatamInstance } from "../utils/axios";
import { sanitizePdfHtml } from "../utils/pdf-generator";
import { serveAuthorizedRepositoryFile } from "../middlewares/repository-auth";
import App from "../lib/server";

describe("Security & bug fixes regression checks", () => {
  it("sets exp claim on generated JWT tokens", () => {
    const prevSecret = ENV.JWT_SECRET;
    if (!ENV.JWT_SECRET) ENV.JWT_SECRET = "test-secret-key";
    try {
      const token = EncryptToken({ id: "123" });
      const decoded = DecryptToken(token) as jwt.JwtPayload;
      assert.equal(decoded.id, "123");
      assert.equal(typeof decoded.exp, "number");
      assert.ok(decoded.exp! > Math.floor(Date.now() / 1000));
    } finally {
      ENV.JWT_SECRET = prevSecret;
    }
  });

  it("treats role ADMIN as admin even when is_admin flag is false", () => {
    assert.equal(isAdminUser({ is_admin: false, role: "ADMIN" }), true);
    assert.equal(isAdminUser({ is_admin: true, role: "PEGAWAI" }), true);
    assert.equal(isAdminUser({ is_admin: false, role: "STAFF_TU" }), false);
    assert.equal(isAdminUser(null), false);
  });

  it("filters unsafe upload extensions in multer UploadDocument", async () => {
    const filter = (UploadDocument as any).fileFilter;
    const run = (originalname: string) =>
      new Promise<{ err: Error | null; accept?: boolean }>((resolve) => {
        filter({}, { originalname }, (err: Error | null, accept?: boolean) =>
          resolve({ err, accept })
        );
      });

    await Promise.all([
      run("surat.docx").then((r) => {
        assert.equal(r.err, null);
        assert.equal(r.accept, true);
      }),
      run("lampiran.PDF").then((r) => {
        assert.equal(r.err, null);
        assert.equal(r.accept, true);
      }),
      run("tte.png").then((r) => {
        assert.equal(r.err, null);
        assert.equal(r.accept, true);
      }),
      run("evil.html").then((r) => {
        assert.ok(r.err instanceof Error);
      }),
      run("xss.svg").then((r) => {
        assert.ok(r.err instanceof Error);
      }),
      run("shell.js").then((r) => {
        assert.ok(r.err instanceof Error);
      }),
    ]);
  });

  it("protects PUT and POST /assign-verifiers/:id with RequireAdmin", () => {
    const stack = (SubmissionRoute as any).stack as any[];
    for (const method of ["put", "post"]) {
      const layer = stack.find(
        (l) => l.route?.path === "/assign-verifiers/:id" && l.route.methods[method]
      );
      assert.ok(layer, `${method.toUpperCase()} /assign-verifiers/:id route must exist`);
      const handlers = layer.route.stack.map((s: any) => s.handle);
      assert.equal(handlers[0], RequireAdmin);
    }
  });

  it("returns JSON 500 from ErrorHandler when headers are not sent", () => {
    let statusCode = 0;
    let body: any = null;
    const res: any = {
      headersSent: false,
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        body = payload;
        return this;
      },
    };
    const req: any = { method: "GET", originalUrl: "/api/v1/test" };
    ErrorHandler(new Error("boom"), req, res, () => {});
    assert.equal(statusCode, 500);
    assert.deepEqual(body, { status: 500, message: "Internal Server Error" });
  });

  it("blocks SaveDraftDocument when overwriting another user's draft", async () => {
    const origFindFirst = prisma.tbl_submission.findFirst;
    (prisma.tbl_submission as any).findFirst = async () => ({
      creator_id: "user-owner",
    });
    let statusCode = 0;
    let body: any = null;
    const req: any = {
      body: {
        html: "<p>hack</p>",
        existing_filepath: "draft-12345.docx",
      },
      cookies: {
        user: { id: "user-attacker", is_admin: false, role: "PEGAWAI" },
      },
    };
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        body = payload;
        return this;
      },
    };
    try {
      await SubmissionController.SaveDraftDocument(req, res);
      assert.equal(statusCode, 403);
      assert.match(String(body?.message || ""), /izin/i);
    } finally {
      (prisma.tbl_submission as any).findFirst = origFindFirst;
    }
  });

  it("does not allow dummy login when ALLOW_DUMMY_LOGIN is false", async () => {
    const prevFlag = ENV.ALLOW_DUMMY_LOGIN;
    const origAdapter = polibatamInstance.defaults.adapter;
    ENV.ALLOW_DUMMY_LOGIN = false;
    let statusCode = 0;
    let resBody: any = null;
    let externalAuthCalled = false;
    polibatamInstance.defaults.adapter = async (config) => {
      externalAuthCalled = true;
      return {
        data: { error_code: 1, error_desc: "invalid" },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };
    const req: any = { body: { username: "admin", password: "any" } };
    const res: any = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: any) {
        resBody = payload;
        return this;
      },
    };
    try {
      await AuthController.Login(req, res);
      assert.equal(externalAuthCalled, true);
      assert.notEqual(resBody?.message, "Login success (Dummy Mode)");
      assert.ok(statusCode >= 400);
    } finally {
      ENV.ALLOW_DUMMY_LOGIN = prevFlag;
      polibatamInstance.defaults.adapter = origAdapter;
    }
  });

  it("strips scripts, iframes, event handlers, and unsafe URLs from PDF HTML", () => {
    const dirty =
      '<p onclick="alert(1)">Halo</p><script>fetch("http://127.0.0.1")</script><iframe src="file:///etc/passwd"></iframe><img src="x" onerror="evil()"><a href="javascript:alert(1)">klik</a>';
    const clean = sanitizePdfHtml(dirty);
    assert.ok(clean.includes("Halo"));
    assert.ok(!/<script|<iframe|onclick|onerror|javascript:|file:/i.test(clean));
  });

  it("blocks /repository without token (401), blocks traversal, denies unowned file (403), allows owner (200)", async () => {
    const publicDir = path.resolve(process.cwd(), "public");
    const ownFile = `draft-owner123-${Date.now()}.docx`;
    const orphanFile = `orphan-${Date.now()}.txt`;
    const ownAbs = path.join(publicDir, ownFile);
    const orphanAbs = path.join(publicDir, orphanFile);
    fs.writeFileSync(ownAbs, "own-draft");
    fs.writeFileSync(orphanAbs, "no-owner");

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
    (prisma.tbm_regulation as any).findMany = async () => [];

    const callHandler = (reqPath: string, user: any) =>
      new Promise<{ status: number; body: any }>((resolve) => {
        const res: any = {
          statusCode: 200,
          headers: {} as Record<string, string>,
          setHeader(k: string, v: string) {
            this.headers[k] = v;
          },
          status(code: number) {
            this.statusCode = code;
            return this;
          },
          json(payload: any) {
            resolve({ status: this.statusCode, body: payload });
            return this;
          },
          sendFile() {
            resolve({ status: this.statusCode, body: "FILE_SENT" });
            return this;
          },
        };
        serveAuthorizedRepositoryFile(
          { path: reqPath, cookies: { user } } as any,
          res
        );
      });

    try {
      // Unauthenticated request against real Express stack -> 401
      const origConnect = prisma.$connect;
      (prisma as any).$connect = async () => {};
      const app = new App().express;
      const server = app.listen(0);
      try {
        const port = (server.address() as any).port;
        const resp = await fetch(`http://127.0.0.1:${port}/repository/${ownFile}`);
        assert.equal(resp.status, 401);
      } finally {
        server.close();
        (prisma as any).$connect = origConnect;
      }

      // Path traversal -> 400
      const trav = await callHandler("/../package.json", {
        id: "owner123",
        is_admin: false,
        role: "PEGAWAI",
      });
      assert.equal(trav.status, 400);

      // Unowned/orphan file (default DENY) -> 403
      const orphan = await callHandler(`/${orphanFile}`, {
        id: "other999",
        is_admin: false,
        role: "PEGAWAI",
      });
      assert.equal(orphan.status, 403);

      // Other user trying to read owner's draft -> 403
      const other = await callHandler(`/${ownFile}`, {
        id: "other999",
        is_admin: false,
        role: "PEGAWAI",
      });
      assert.equal(other.status, 403);

      // Owner reading own draft -> 200
      const owner = await callHandler(`/${ownFile}`, {
        id: "owner123",
        is_admin: false,
        role: "PEGAWAI",
      });
      assert.equal(owner.status, 200);
      assert.equal(owner.body, "FILE_SENT");
    } finally {
      (prisma.tbl_document as any).findMany = origFindDocs;
      (prisma.tbl_submission as any).findMany = origFindSubs;
      (prisma.tbl_submission_attachment as any).findMany = origFindAtts;
      (prisma.tbl_document_version as any).findMany = origFindVers;
      (prisma.tbm_template as any).findMany = origFindTpls;
      (prisma.tbm_user as any).findMany = origFindUsers;
      (prisma.tbm_regulation as any).findMany = origFindRegs;
      if (fs.existsSync(ownAbs)) fs.unlinkSync(ownAbs);
      if (fs.existsSync(orphanAbs)) fs.unlinkSync(orphanAbs);
    }
  });

  it("emits JWT containing only id (no secretkey or user object) on Login", async () => {
    const prevSecret = ENV.JWT_SECRET;
    const prevDummy = ENV.ALLOW_DUMMY_LOGIN;
    const prevNodeEnv = ENV.NODE_ENV;
    if (!ENV.JWT_SECRET) ENV.JWT_SECRET = "test-secret-key";
    ENV.ALLOW_DUMMY_LOGIN = true;
    ENV.NODE_ENV = "development";

    const origUpsert = prisma.tbm_user.upsert;
    const origGetStages = VerificationRepository.GetUserVerifierStages;
    (prisma.tbm_user as any).upsert = async () => ({
      id: "dosen",
      nip: "dosen",
      nama: "Dr. Budi Santoso",
      is_admin: false,
      role: "PEGAWAI",
      is_active: true,
      is_deleted: false,
    });
    (VerificationRepository as any).GetUserVerifierStages = async () => [];

    let body: any = null;
    const res: any = {
      status() {
        return this;
      },
      json(payload: any) {
        body = payload;
        return this;
      },
    };
    try {
      await AuthController.Login(
        { body: { username: "dosen", password: "x" } } as any,
        res
      );
      const token = body?.data?.token;
      assert.ok(token);
      const decoded = DecryptToken(token) as jwt.JwtPayload;
      assert.equal(decoded.id, "dosen");
      assert.equal(decoded.secretkey, undefined);
      assert.equal(decoded.user, undefined);
    } finally {
      ENV.JWT_SECRET = prevSecret;
      ENV.ALLOW_DUMMY_LOGIN = prevDummy;
      ENV.NODE_ENV = prevNodeEnv;
      (prisma.tbm_user as any).upsert = origUpsert;
      (VerificationRepository as any).GetUserVerifierStages = origGetStages;
    }
  });

  it("VerifyAuthToken reads decode.id from tbm_user without exposing secretkey and rejects missing/legacy tokens with 401", async () => {
    const prevSecret = ENV.JWT_SECRET;
    if (!ENV.JWT_SECRET) ENV.JWT_SECRET = "test-secret-key";
    const origFindFirst = prisma.tbm_user.findFirst;

    const runAuth = async (token: string) => {
      let statusCode = 200;
      let calledNext = false;
      const req: any = {
        headers: { authorization: `Bearer ${token}` },
        originalUrl: "/api/v1/user/profile",
        cookies: {},
      };
      const res: any = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json() {
          return this;
        },
      };
      await VerifyAuthToken(req, res, () => {
        calledNext = true;
      });
      return { statusCode, calledNext, req };
    };

    try {
      (prisma.tbm_user as any).findFirst = async ({ where }: any) =>
        where?.id === "u-1"
          ? { id: "u-1", nip: "u-1", nama: "Tester", is_admin: false, role: "PEGAWAI", is_active: true, is_deleted: false }
          : null;

      // Legacy token without top-level id -> 401
      const legacy = await runAuth(EncryptToken({ secretkey: "old", user: { nip: "u-1" } }));
      assert.equal(legacy.statusCode, 401);
      assert.equal(legacy.calledNext, false);

      // Unknown user id in DB -> 401 (no Polibatam API fallback)
      const unknown = await runAuth(EncryptToken({ id: "missing-user" }));
      assert.equal(unknown.statusCode, 401);
      assert.equal(unknown.calledNext, false);

      // Valid id-only token -> next() and req.cookies.secretkey stays undefined
      const valid = await runAuth(EncryptToken({ id: "u-1" }));
      assert.equal(valid.statusCode, 200);
      assert.equal(valid.calledNext, true);
      assert.equal(valid.req.cookies.user.id, "u-1");
      assert.equal(valid.req.cookies.secretkey, undefined);
    } finally {
      ENV.JWT_SECRET = prevSecret;
      (prisma.tbm_user as any).findFirst = origFindFirst;
    }
  });

  it("checkOrInsertUser rejects missing DB users with 401 without calling Polibatam API", async () => {
    const origFindFirst = prisma.tbm_user.findFirst;
    (prisma.tbm_user as any).findFirst = async () => null;
    try {
      await assert.rejects(
        () => UserRepository.checkOrInsertUser({ nip: "unknown-nip" }),
        (err: any) => err?.statusCode === 401
      );
    } finally {
      (prisma.tbm_user as any).findFirst = origFindFirst;
    }
  });

  it("GenerateUser and generateUnit use Polibatam.getServiceToken instead of req.cookies.secretkey", async () => {
    const origGetServiceToken = Polibatam.getServiceToken;
    const origAdapter = polibatamInstance.defaults.adapter;
    const origFetchAdmins = UserRepository.fetchAdmins;
    const origUserBulkStore = UserRepository.bulkStore;
    const origUnitBulkStore = UnitRepository.bulkStore;

    const capturedBodies: string[] = [];
    (Polibatam as any).getServiceToken = async () => "srv-token-abc";
    polibatamInstance.defaults.adapter = async (config) => {
      const payloadText =
        typeof config.data?.get === "function"
          ? String(config.data.get("token") || "")
          : Buffer.isBuffer(config.data)
            ? config.data.toString("utf8")
            : typeof config.data === "string"
              ? config.data
              : JSON.stringify(config.data || {});
      capturedBodies.push(payloadText);
      return {
        data: { data: [] },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };
    (UserRepository as any).fetchAdmins = async () => [];
    (UserRepository as any).bulkStore = async () => {};
    (UnitRepository as any).bulkStore = async () => ({ count: 0 });

    const makeMockRes = () => {
      let statusCode = 200;
      return {
        get statusCode() {
          return statusCode;
        },
        res: {
          status(code: number) {
            statusCode = code;
            return this;
          },
          json() {
            return this;
          },
        } as any,
      };
    };

    try {
      const rUser = makeMockRes();
      await UserController.GenerateUser({ cookies: {} } as any, rUser.res);
      assert.equal(rUser.statusCode, 200);

      const rUnit = makeMockRes();
      await UnitController.generateUnit({ cookies: {} } as any, rUnit.res);
      assert.equal(rUnit.statusCode, 200);

      assert.equal(capturedBodies.length, 2);
      assert.ok(capturedBodies.every((b) => b.includes("srv-token-abc")));
    } finally {
      (Polibatam as any).getServiceToken = origGetServiceToken;
      polibatamInstance.defaults.adapter = origAdapter;
      (UserRepository as any).fetchAdmins = origFetchAdmins;
      (UserRepository as any).bulkStore = origUserBulkStore;
      (UnitRepository as any).bulkStore = origUnitBulkStore;
    }
  });
});
