import { Request, Response } from "express";
import {
  ErrorResponse,
  Forbidden,
  NotFound,
  Ok,
} from "../../utils/api-response";

import DocumentRepository from "./document.Repository";
import { tbm_user } from "@prisma/client";

class DocumentController {
  async get(req: Request, res: Response) {
    try {
      const { search, page, page_size } = req.query;
      const { type, start_date, end_date } = req.query;

      const result = await DocumentRepository.fetch({
        search: search ? String(search) : undefined,

        page: page ? Number(page) : 1,
        page_size: page_size ? Number(page_size) : 10,
        type: type ? String(type) : undefined,

        user: req.cookies.user,

        start_date: start_date ? new Date(String(start_date)) : undefined,
        end_date: end_date ? new Date(String(end_date)) : undefined,
      });

      return Ok({ res, data: result.data, pagination: result.pagination });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async getById(req: Request, res: Response) {
    try {
      const { id } = req.params;

      const result = await DocumentRepository.fetchAuthorizedById(
        id,
        req.cookies.user
      );

      if (result.status === "not_found") {
        return NotFound({ res, message: "Dokumen tidak ditemukan." });
      }
      if (result.status === "forbidden") {
        return Forbidden({
          res,
          message: "Anda tidak memiliki hak akses untuk melihat dokumen ini.",
        });
      }

      return Ok({ res, data: result.data });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async download(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const result = await DocumentRepository.getAuthorizedDownload(
        id,
        req.cookies.user
      );

      if (result.status === "not_found") {
        return NotFound({ res, message: "Dokumen tidak ditemukan." });
      }
      if (result.status === "forbidden") {
        return Forbidden({
          res,
          message: "Anda tidak memiliki hak akses untuk mengunduh dokumen ini.",
        });
      }
      if (result.status === "file_missing") {
        return NotFound({
          res,
          message: "Berkas dokumen resmi belum tersedia di server.",
        });
      }

      res.setHeader(
        "Content-Type",
        result.isPdf ? "application/pdf" : "application/octet-stream"
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${result.filename}"`
      );
      return res.status(200).download(result.filePath, result.filename);
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async download(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const result = await DocumentRepository.getAuthorizedDownload(
        id,
        req.cookies.user
      );

      if (result.status === "not_found") {
        return NotFound({ res, message: "Dokumen tidak ditemukan." });
      }
      if (result.status === "forbidden") {
        return Forbidden({
          res,
          message: "Anda tidak memiliki hak akses untuk mengunduh dokumen ini.",
        });
      }
      if (result.status === "file_missing") {
        return NotFound({
          res,
          message: "Berkas dokumen resmi belum tersedia di server.",
        });
      }

      res.setHeader(
        "Content-Type",
        result.isPdf ? "application/pdf" : "application/octet-stream"
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${result.filename}"`
      );
      return res.status(200).download(result.filePath, result.filename);
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async CreateDocument(req: Request, res: Response) {
    try {
      await DocumentRepository.store({
        creator: req.cookies.user,
        body: req.body,
      });

      return Ok({ res, message: "Document created successfully" });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async EditDocument(req: Request, res: Response) {
    try {
      const { id } = req.params;

      await DocumentRepository.update({
        id,
        body: req.body,
        modifier: req.cookies.user,
      });

      return Ok({ res, message: "Document updated successfully" });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async DeleteDocument(req: Request, res: Response) {
    try {
      const { id } = req.params;
      await DocumentRepository.destroy(id);

      return Ok({ res, message: "Document deleted successfully" });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export default new DocumentController();
