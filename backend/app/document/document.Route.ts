import { Router } from "express";

import DocumentController from "./document.Controller";
import DocumentMiddleware from "./document.Middleware";
import { RequireRole } from "../../middlewares/auth";
import { USER_ROLE } from "../../constants";

const DocumentRoute = Router()
  .get("/", DocumentController.get)
  .get("/:id/download", DocumentController.download)
  .get("/:id", DocumentController.getById)
  .post(
    "/",
    RequireRole(USER_ROLE.ADMIN, USER_ROLE.STAFF_TU),
    DocumentMiddleware.DocumentUploadMiddleware,
    DocumentMiddleware.DocumentSchemaMiddleware,
    DocumentController.CreateDocument
  )
  .put(
    "/:id",
    RequireRole(USER_ROLE.ADMIN, USER_ROLE.STAFF_TU),
    DocumentMiddleware.DocumentUploadMiddleware,
    DocumentMiddleware.DocumentSchemaMiddleware,
    DocumentController.EditDocument
  )
  .delete(
    "/:id",
    RequireRole(USER_ROLE.ADMIN, USER_ROLE.STAFF_TU),
    DocumentController.DeleteDocument
  );

export default DocumentRoute;
