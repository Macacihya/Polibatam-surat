import { Request, Response } from "express";
import { ErrorResponse, Ok } from "../../utils/api-response";
import backupRepository from "./backup.Repository";

class BackupController {
  async Export(req: Request, res: Response) {
    try {
      const saveCopy = req.query.save !== "false";
      const result = await backupRepository.exportBackup({ saveToDisk: saveCopy });

      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${result.filename}"`
      );
      res.setHeader("Content-Length", String(result.buffer.length));
      return res.status(200).send(result.buffer);
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async Restore(req: Request, res: Response) {
    try {
      const file = req.file;
      if (!file || !file.buffer) {
        throw new Error("File arsip backup (.zip) wajib diunggah pada field 'file'.");
      }

      const result = await backupRepository.restoreBackup(file.buffer);
      return Ok({
        res,
        data: result,
        message: "Backup data dan dokumen berhasil dipulihkan.",
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export default new BackupController();
