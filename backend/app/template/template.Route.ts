import { Router } from "express";
import templateController from "./template.Controller";
import { UploadDocument } from "../../utils/multer";
import { RequireAdmin } from "../../middlewares/auth";

const TemplateRoute = Router()
  .get("/", templateController.Get)
  .get("/:id/download", templateController.DownloadFile)
  .get("/:id/content", templateController.GetContent)
  .get("/:id", templateController.GetById)
  .post("/", RequireAdmin, UploadDocument.single("file"), templateController.Create)
  .put("/:id", RequireAdmin, UploadDocument.single("file"), templateController.Edit)
  .delete("/:id", RequireAdmin, templateController.Delete);

export default TemplateRoute;
