import { Router } from "express";
import documentTypeController from "./document-type.Controller";
import { RequireAdmin } from "../../middlewares/auth";

const DocumentTypeRoute = Router()
  .get("/", documentTypeController.Get)
  .get("/:id", documentTypeController.GetById)
  .post("/", RequireAdmin, documentTypeController.Create)
  .put("/:id", RequireAdmin, documentTypeController.Edit)
  .delete("/:id", RequireAdmin, documentTypeController.Delete);

export default DocumentTypeRoute;
