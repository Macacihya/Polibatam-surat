import { logger } from "../lib/logger";
import { Request, Response, NextFunction } from "express";

export const ErrorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  logger.error(
    `Request Error: ${req.method} ${req.originalUrl} | ${err?.message || err}`
  );

  if (res.headersSent) return next(err);

  return res.status(500).json({
    status: 500,
    message: "Internal Server Error",
  });
};
