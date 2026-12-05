import { Router } from "express";
import numberingController from "./numbering.Controller";
import { RequireAdmin, RequireRole } from "../../middlewares/auth";
import { USER_ROLE } from "../../constants";

const NumberingRoute = Router()
  .get("/preview", numberingController.Preview)
  .get("/", RequireRole(USER_ROLE.ADMIN, USER_ROLE.STAFF_TU), numberingController.Get)
  .post("/", RequireAdmin, numberingController.Create)
  .put("/:id", RequireAdmin, numberingController.Edit)
  .delete("/:id", RequireAdmin, numberingController.Delete);

export default NumberingRoute;
