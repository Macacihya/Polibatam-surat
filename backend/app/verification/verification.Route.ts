import { Router } from "express";
import verificationController from "./verification.Controller";
import { RequireAdmin } from "../../middlewares/auth";

const VerificationRoute = Router()
  .get("/stages", verificationController.GetStages)
  .post("/stages/:stage/verifiers", RequireAdmin, verificationController.AddVerifier)
  .delete("/stages/:stage/verifiers/:nip", RequireAdmin, verificationController.RemoveVerifier)
  .get("/approvals", verificationController.GetApprovals)
  .put("/approvals/:id/approve", verificationController.Approve)
  .put("/approvals/:id/revision", verificationController.RequestRevision)
  .put("/approvals/:id/reject", verificationController.Reject);

export default VerificationRoute;
