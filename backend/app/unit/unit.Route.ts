import { Router } from "express";
import { UnitController } from "./unit.Controller";
import { RequireAdmin } from "../../middlewares/auth";

export const UnitRoute = Router()
  .post("/generate", RequireAdmin, UnitController.generateUnit)

  .get("/", UnitController.get)
  .get("/:id", UnitController.getOne)
  .post("/", RequireAdmin, UnitController.create)
  .put("/:id", RequireAdmin, UnitController.update)
  .delete("/:id", RequireAdmin, UnitController.destroy);
