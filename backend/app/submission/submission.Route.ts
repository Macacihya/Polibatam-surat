import { Router } from "express";

import submissionMiddleware from "./submission.Middleware";
import submissionController from "./submission.Controller";
import verificationController from "../verification/verification.Controller";
import { RequireAdmin, RequireRole, RequireVerifier } from "../../middlewares/auth";
import { USER_ROLE } from "../../constants";

const SubmissionRoute = Router()
  .put("/status/:id", submissionMiddleware.UpdateStatusMiddleware, submissionController.UpdateStatus)
  .put("/publish/:id", RequireRole(USER_ROLE.ADMIN, USER_ROLE.STAFF_TU), submissionMiddleware.UploadMiddleware, submissionMiddleware.SchemaPublishMiddleware, submissionController.Publish)
  .put("/assign-verifiers/:id", RequireAdmin, submissionMiddleware.CheckId, submissionMiddleware.SchemaAssignVerifiersMiddleware, submissionController.AssignVerifiers)
  .post("/assign-verifiers/:id", RequireAdmin, submissionMiddleware.CheckId, submissionMiddleware.SchemaAssignVerifiersMiddleware, submissionController.AssignVerifiers)
  .put("/:id/replace-verifier", RequireAdmin, submissionMiddleware.CheckId, submissionController.ReplaceStageVerifier)
  .put("/verify/:id", RequireVerifier, submissionMiddleware.CheckId, submissionMiddleware.SchemaVerifyMiddleware, submissionController.VerifySubmission)
  .post("/verify/:id", RequireVerifier, submissionMiddleware.CheckId, submissionMiddleware.SchemaVerifyMiddleware, submissionController.VerifySubmission)

  // Draft Word Document (No-Docker Word Editor) & Tracking
  .post("/draft-document", submissionMiddleware.UploadDraftDocxMiddleware, submissionController.SaveDraftDocument)
  .get("/:id/document", submissionMiddleware.CheckId, submissionController.GetDocumentContent)
  .get("/:id/versions", submissionMiddleware.CheckId, submissionController.GetVersions)
  .get("/:id/verification", submissionMiddleware.CheckId, verificationController.GetTracking)

  // MAIN CRUD
  .get("/", submissionController.Get)
  .get("/:id", submissionController.GetById)
  .post("/", submissionMiddleware.UploadMiddleware, submissionMiddleware.SchemaMiddleware, submissionController.Create)
  .put("/:id", submissionMiddleware.UploadMiddleware, submissionMiddleware.CheckId, submissionMiddleware.SchemaMiddleware, submissionController.Edit)
  .delete("/:id", submissionMiddleware.CheckId, submissionController.Delete);

export default SubmissionRoute;
