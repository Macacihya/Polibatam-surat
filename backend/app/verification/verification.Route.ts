import { Router } from "express";
import verificationController from "./verification.Controller";
import { RequireAdmin, RequireVerifier } from "../../middlewares/auth";

const VerificationRoute = Router()
  .get("/stages", RequireVerifier, verificationController.GetStages)
  .post("/stages/:stage/verifiers", RequireAdmin, verificationController.AddVerifier)
  .delete("/stages/:stage/verifiers/:nip", RequireAdmin, verificationController.RemoveVerifier)
  .get("/approvals", RequireVerifier, verificationController.GetApprovals)
  .put("/approvals/:id/approve", RequireVerifier, verificationController.Approve)
  .put("/approvals/:id/revision", RequireVerifier, verificationController.RequestRevision)
  .put("/approvals/:id/reject", RequireVerifier, verificationController.Reject);

export default VerificationRoute;
