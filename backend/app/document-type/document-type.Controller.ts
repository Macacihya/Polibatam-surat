import { Request, Response } from "express";
import { ErrorResponse, Ok } from "../../utils/api-response";
import documentTypeRepository from "./document-type.Repository";

class DocumentTypeController {
  async Get(req: Request, res: Response) {
    try {
      const { search, is_active } = req.query;
      const data = await documentTypeRepository.fetchAll({
        search: search ? String(search) : undefined,
        is_active:
          is_active !== undefined && is_active !== ""
            ? String(is_active) === "true"
            : undefined,
      });
      return Ok({ res, data });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async GetById(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const data = await documentTypeRepository.fetchById(id);
      return Ok({ res, data });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Create(req: Request, res: Response) {
    try {
      const data = await documentTypeRepository.store(req.body);
      return Ok({ res, data, message: "Jenis naskah dinas berhasil ditambahkan." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Edit(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const data = await documentTypeRepository.update(id, req.body);
      return Ok({ res, data, message: "Jenis naskah dinas berhasil diperbarui." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Delete(req: Request, res: Response) {
    try {
      const { id } = req.params;
      await documentTypeRepository.destroy(id);
      return Ok({ res, message: "Jenis naskah dinas berhasil dihapus." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export default new DocumentTypeController();
