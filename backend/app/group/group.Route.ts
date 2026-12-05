import { Router } from "express";

import GroupController from "./group.Controller";
import GroupMiddleware from "./group.Middleware";
import { RequireAdmin } from "../../middlewares/auth";

const GroupRoute = Router()
  .get("/", GroupController.GetGroup)
  .get("/:id", GroupController.GetGroupById)
  .post("/", RequireAdmin, GroupMiddleware.GroupSchemaMiddleware, GroupController.CreateGroup)
  .put("/:id", RequireAdmin, GroupMiddleware.GroupSchemaMiddleware, GroupController.EditGroup)
  .delete("/:id", RequireAdmin, GroupController.DeleteGroup);

export default GroupRoute;
