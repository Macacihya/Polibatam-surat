import { Router } from "express";
import multer from "multer";
import { RequireAdmin } from "../../middlewares/auth";
import backupController from "./backup.Controller";

const uploadBackupZip = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 200 * 1024 * 1024, // 200MB max backup archive
  },
});

const BackupRoute = Router()
  .use(RequireAdmin)
  .get("/export", backupController.Export)
  .post("/export", backupController.Export)
  .post("/restore", uploadBackupZip.single("file"), backupController.Restore);

export default BackupRoute;
