import { Router } from "express";

import UserController from "./user.Controller";
import { RequireAdmin } from "../../middlewares/auth";
import { UploadDocument } from "../../utils/multer";

const UserRoute = Router()
  .post("/generate", RequireAdmin, UserController.GenerateUser)

  .put("/role/:id", RequireAdmin, UserController.ToggleUserRole)
  .get("/profile", UserController.GetProfile)
  .put("/profile", UploadDocument.single("tte_file"), UserController.UpdateProfile)

  .get("/", UserController.GetUser)
  .get("/:id", UserController.GetUserByNIP)
  .post("/", RequireAdmin, UserController.CreateUser)
  .put("/:id", RequireAdmin, UserController.UpdateUser)
  .delete("/:id", RequireAdmin, UserController.DeleteUser);

export default UserRoute;
