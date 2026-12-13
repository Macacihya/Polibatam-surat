import { Router } from "express";
import { RequireAdmin, VerifyAuthToken } from "../middlewares/auth";
import { Request, Response } from "express";
import { Ok } from "../utils/api-response";
import { normalizeUserRole } from "../constants";

import AuthRoute from "../app/auth/auth.Route";
import verificationRepository from "../app/verification/verification.Repository";

import { protectedRoutes } from "./protected";
import { generatedRoutes } from "./generated";

const routes = Router();

// AUTH
routes.use("/", AuthRoute);

routes.use("/generate", VerifyAuthToken, RequireAdmin, generatedRoutes);
routes.use("/", VerifyAuthToken, protectedRoutes);

// WHOAMI
routes.get("/whoami", VerifyAuthToken, async (req: Request, res: Response) => {
  const user = req.cookies.user;
  const verifier_stages = await verificationRepository.GetUserVerifierStages(user);

  return Ok({
    res,
    data: {
      ...user,
      role: normalizeUserRole(user),
      verifier_stages,
    },
  });
});

export default routes;
