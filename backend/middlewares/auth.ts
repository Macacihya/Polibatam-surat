import { Request, Response, NextFunction } from "express";
import { logWithoutConsole } from "../lib/logger";
import { Forbidden, Unauthorized, ErrorResponse } from "../utils/api-response";
import { DecryptToken } from "../utils/jwt";
import prisma from "../lib/prisma";
import verificationRepository from "../app/verification/verification.Repository";
import { USER_ROLE, normalizeUserRole } from "../constants";

export const VerifyAuthToken = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const BearerToken = req.headers.authorization;
  if (!BearerToken) return Unauthorized({ res, message: "Unauthorized" });

  try {
    const token = BearerToken.split(" ")[1];
    if (!token) return Unauthorized({ res, message: "Unauthorized" });

    const decode = DecryptToken(token);
    const decodedId =
      decode && typeof decode === "object" && typeof (decode as any).id === "string"
        ? (decode as any).id.trim()
        : "";
    if (!decodedId) return Unauthorized({ res, message: "Session Expired" });

    const userRecord = await prisma.tbm_user.findFirst({
      where: { id: decodedId, is_deleted: false },
    });
    if (!userRecord || userRecord.is_deleted || userRecord.is_active === false) {
      return Unauthorized({ res, message: "Unauthorized" });
    }

    const user = {
      ...userRecord,
      role: normalizeUserRole(userRecord),
    };

    logWithoutConsole({
      level: "info",
      message: `${user?.nama} is accessing ${req.originalUrl}`,
    });

    if (!req.cookies) req.cookies = {};
    req.cookies.user = user;
    next();
  } catch (error) {
    return Unauthorized({ res, message: "Unauthorized" });
  }
};

export const RequireRole = (...allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.cookies?.user;
    if (!user) {
      return Unauthorized({ res, message: "Unauthorized" });
    }

    const effectiveRole = normalizeUserRole(user);
    if (
      user.is_admin ||
      effectiveRole === USER_ROLE.ADMIN ||
      allowedRoles.includes(effectiveRole)
    ) {
      return next();
    }

    return Forbidden({
      res,
      message: "Anda tidak memiliki hak akses untuk melakukan aksi ini.",
    });
  };
};

export const RequireAdmin = RequireRole(USER_ROLE.ADMIN);

export const RequireVerifier = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const user = req.cookies?.user;
  if (!user) {
    return Unauthorized({ res, message: "Unauthorized" });
  }

  try {
    const effectiveRole = normalizeUserRole(user);
    if (
      user.is_admin ||
      effectiveRole === USER_ROLE.ADMIN ||
      effectiveRole === USER_ROLE.VERIFIKATOR ||
      effectiveRole === USER_ROLE.PIMPINAN
    ) {
      return next();
    }

    const stages = await verificationRepository.GetUserVerifierStages(user);
    if (stages.length > 0) {
      return next();
    }

    return Forbidden({
      res,
      message: "Anda tidak memiliki hak akses sebagai verifikator.",
    });
  } catch (error) {
    return ErrorResponse({ res, error });
  }
};
