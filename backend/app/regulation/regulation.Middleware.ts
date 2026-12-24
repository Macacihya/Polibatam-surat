import fs from "fs";
import path from "path";
import { Request, Response, NextFunction } from "express";
import { ErrorResponse } from "../../utils/api-response";
import { UploadDocument } from "../../utils/multer";
import { normalizeStoredFilepath } from "../../utils/docx-editor";
import { RegulationBulkSchema, RegulationSchema } from "./regulation.Schema";

class Middleware {
  async upload(req: Request, res: Response, next: NextFunction) {
    if (!req.is("multipart/form-data")) {
      return next();
    }

    return UploadDocument.single("file")(req, res, (err) => {
      if (err) return ErrorResponse({ res, error: err });

      if (req.file) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        if (ext !== ".pdf") {
          try {
            if (req.file.path && fs.existsSync(req.file.path)) {
              fs.unlinkSync(req.file.path);
            }
          } catch {
            // ignore cleanup failure
          }
          return ErrorResponse({
            res,
            error: new Error("Berkas regulasi harus berformat PDF (.pdf)."),
          });
        }
        req.body.filepath = req.file.filename;
      } else if (typeof req.body.filepath === "string" && req.body.filepath.trim()) {
        req.body.filepath = normalizeStoredFilepath(req.body.filepath);
      } else if (req.body.filepath === "") {
        delete req.body.filepath;
      }

      return next();
    });
  }

  async schema(req: Request, res: Response, next: NextFunction) {
    try {
      const validate = RegulationSchema.parse(req.body);

      req.body = validate;
      next();
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async bulkSchema(req: Request, res: Response, next: NextFunction) {
    try {
      const validate = RegulationBulkSchema.parse(req.body);

      req.body = validate;
      next();
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export const RegulationMiddleware = new Middleware();
