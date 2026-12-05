import { Router } from "express";

import UserController from "./user.Controller";
import { RequireAdmin } from "../../middlewares/auth";

const UserRoute = Router()
  .post("/generate", RequireAdmin, UserController.GenerateUser)

  .put("/role/:id", RequireAdmin, UserController.ToggleUserRole)

  .get("/", UserController.GetUser)
  .get("/:id", UserController.GetUserByNIP);

export default UserRoute;
