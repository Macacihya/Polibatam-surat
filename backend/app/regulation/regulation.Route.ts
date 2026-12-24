import { Router } from "express";
import { RegulationController } from "./regulation.Controller";
import { RegulationMiddleware } from "./regulation.Middleware";
import { RequireAdmin } from "../../middlewares/auth";

export const RegulationRoute = Router()
  .get("/", RegulationController.get)
  .get("/:id", RegulationController.getOne)
  .post(
    "/",
    RequireAdmin,
    RegulationMiddleware.upload,
    RegulationMiddleware.schema,
    RegulationController.create
  )
  .post(
    "/bulk",
    RequireAdmin,
    RegulationMiddleware.bulkSchema,
    RegulationController.bulkCreate
  )
  .put(
    "/:id",
    RequireAdmin,
    RegulationMiddleware.upload,
    RegulationMiddleware.schema,
    RegulationController.update
  )
  .delete("/:id", RequireAdmin, RegulationController.delete);
