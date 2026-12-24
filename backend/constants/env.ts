import { config as configDotenv } from "dotenv";

configDotenv();

const isProd = process.env.NODE_ENV === "production";

const requireSecret = (name: string): string => {
  const val = process.env[name]?.trim() ?? "";
  if (!val && isProd) {
    throw new Error(`Environment variable ${name} wajib diset pada mode produksi.`);
  }
  return val;
};

export const ENV = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  ALLOW_DUMMY_LOGIN: process.env.ALLOW_DUMMY_LOGIN === "true",

  APP_URL: process.env.APP_URL ?? "https://sk.polibatam.ac.id/backend",
  POLIBATAM_API_URL:
    process.env.POLIBATAM_API_URL ?? "https://sid.polibatam.ac.id/api/v1.php",
  POLIBATAM_API_USERNAME: process.env.POLIBATAM_API_USERNAME ?? "",
  POLIBATAM_API_PASSWORD: process.env.POLIBATAM_API_PASSWORD ?? "",

  API_VERSION: process.env.API_VERSION ?? "api/v1",
  API_PORT: process.env.API_PORT ?? "3000",

  LOG_DIR: process.env.LOG_DIR ?? "./logs",

  ENCRYPTION_KEY: requireSecret("ENCRYPTION_KEY"),

  JWT_SECRET: requireSecret("JWT_SECRET"),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? "7d",

  FRONTEND_URL: process.env.FRONTEND_URL ?? "http://localhost:5173",
  SMTP_HOST: process.env.SMTP_HOST ?? "",
  SMTP_PORT: Number(process.env.SMTP_PORT ?? 587),
  SMTP_SECURE: process.env.SMTP_SECURE === "true",
  SMTP_USER: process.env.SMTP_USER ?? "",
  SMTP_PASS: process.env.SMTP_PASS ?? "",
  SMTP_FROM:
    process.env.SMTP_FROM ?? '"SEPAKAT Polibatam" <no-reply@polibatam.ac.id>',
};
