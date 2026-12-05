import { Request, Response } from "express";
import { ErrorResponse, Ok } from "../../utils/api-response";
import numberingRepository from "./numbering.Repository";

class NumberingController {
  async Get(req: Request, res: Response) {
    try {
      const data = await numberingRepository.fetchAll();
      return Ok({ res, data });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Preview(req: Request, res: Response) {
    try {
      const { type, unit } = req.query;
      const data = await numberingRepository.preview(
        type ? String(type) : "SURAT_KEPUTUSAN",
        unit ? String(unit) : undefined
      );
      return Ok({ res, data });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Create(req: Request, res: Response) {
    try {
      const data = await numberingRepository.store(req.body);
      return Ok({ res, data, message: "Pola penomoran surat berhasil ditambahkan." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Edit(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const data = await numberingRepository.update(id, req.body);
      return Ok({ res, data, message: "Pola penomoran surat berhasil diperbarui." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Delete(req: Request, res: Response) {
    try {
      const { id } = req.params;
      await numberingRepository.destroy(id);
      return Ok({ res, message: "Pola penomoran surat berhasil dihapus." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export default new NumberingController();
