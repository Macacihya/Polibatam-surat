import { Request, Response } from "express";
import { ErrorResponse, Forbidden, NotFound, Ok } from "../../utils/api-response";
import verificationRepository from "./verification.Repository";
import submissionRepository from "../submission/submission.Repository";

class VerificationController {
  async GetStages(req: Request, res: Response) {
    try {
      const data = await verificationRepository.GetStages();
      return Ok({ res, data });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async AddVerifier(req: Request, res: Response) {
    try {
      const stage = Number(req.params.stage);
      const { nip } = req.body;
      if (!nip) {
        throw new Error("NIP verifikator wajib diisi.");
      }

      const result = await verificationRepository.AddVerifier({ stage, nip });
      return Ok({ res, message: result.message, data: result.user });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async RemoveVerifier(req: Request, res: Response) {
    try {
      const stage = Number(req.params.stage);
      const { nip } = req.params;
      if (!nip) {
        throw new Error("NIP verifikator wajib diisi.");
      }

      const result = await verificationRepository.RemoveVerifier({ stage, nip });
      return Ok({ res, message: result.message });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async GetApprovals(req: Request, res: Response) {
    try {
      const { stage, page, page_size, search } = req.query;
      const data = await verificationRepository.GetApprovals({
        stage: stage ? Number(stage) : undefined,
        page: page ? Number(page) : undefined,
        page_size: page_size ? Number(page_size) : undefined,
        search: search ? String(search) : undefined,
        user: req.cookies.user,
      });

      return Ok({
        res,
        data: data.rows,
        pagination: data.pagination,
        meta: data.meta,
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Approve(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { remarks, stage } = req.body;
      const user = req.cookies.user;

      await submissionRepository.VerifySubmission({
        submission_id: id,
        action: "APPROVE",
        remarks,
        expected_stage: stage !== undefined ? Number(stage) : undefined,
        user,
      });

      return Ok({ res, message: "Surat berhasil disetujui." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async RequestRevision(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { remarks, stage } = req.body;
      const user = req.cookies.user;

      if (!remarks || String(remarks).trim() === "") {
        throw new Error("Catatan revisi wajib diisi.");
      }

      await submissionRepository.VerifySubmission({
        submission_id: id,
        action: "REVISION",
        remarks,
        expected_stage: stage !== undefined ? Number(stage) : undefined,
        user,
      });

      return Ok({ res, message: "Permintaan revisi berhasil dikirim." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Reject(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { remarks, stage } = req.body;
      const user = req.cookies.user;

      if (!remarks) {
        throw new Error("Catatan penolakan wajib diisi.");
      }

      await submissionRepository.VerifySubmission({
        submission_id: id,
        action: "REJECT",
        remarks,
        expected_stage: stage !== undefined ? Number(stage) : undefined,
        user,
      });

      return Ok({ res, message: "Surat berhasil ditolak." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async GetTracking(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const access = await submissionRepository.checkUserAccess(
        id,
        req.cookies.user
      );

      if (access.status === "not_found") {
        return NotFound({ res, message: "Pengajuan tidak ditemukan." });
      }
      if (access.status === "forbidden") {
        return Forbidden({
          res,
          message: "Anda tidak memiliki hak akses untuk melacak pengajuan ini.",
        });
      }

      const data = await verificationRepository.GetTracking(id);
      return Ok({ res, data });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export default new VerificationController();
