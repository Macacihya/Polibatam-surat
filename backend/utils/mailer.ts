import nodemailer, { Transporter } from "nodemailer";
import { ENV } from "../constants";
import { logWithoutConsole } from "../lib/logger";
import prisma from "../lib/prisma";

let cachedTransporter: Transporter | null = null;

const escapeHtml = (value: string) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => {
    const map: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[ch];
  });

function getTransporter(): Transporter | null {
  const pass = ENV.SMTP_PASS.replace(/\s+/g, "");
  if (!ENV.SMTP_HOST || !ENV.SMTP_USER || !pass) {
    return null;
  }
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: ENV.SMTP_HOST,
      port: ENV.SMTP_PORT || 587,
      secure: ENV.SMTP_SECURE,
      auth: {
        user: ENV.SMTP_USER,
        pass,
      },
    });
  }
  return cachedTransporter;
}

export async function sendNotificationEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}): Promise<{ sent: boolean; skipped?: boolean; error?: string }> {
  const recipients = (Array.isArray(to) ? to : [to]).filter(
    (email) => Boolean(email && email.includes("@"))
  );
  if (recipients.length === 0) {
    return { sent: false, skipped: true };
  }

  const transporter = getTransporter();
  if (!transporter) {
    logWithoutConsole({
      level: "info",
      message: `[MAILER FALLBACK] SMTP belum dikonfigurasi. To=${recipients.join(",")} | Subject=${subject}`,
    });
    return { sent: false, skipped: true };
  }

  try {
    await transporter.sendMail({
      from: ENV.SMTP_FROM,
      to: recipients.join(", "),
      subject,
      text: text || html.replace(/<[^>]+>/g, " ").trim(),
      html,
    });
    logWithoutConsole({
      level: "info",
      message: `[MAILER SENT] To=${recipients.join(",")} | Subject=${subject}`,
    });
    return { sent: true };
  } catch (err: any) {
    logWithoutConsole({
      level: "error",
      message: `[MAILER ERROR] To=${recipients.join(",")} | Subject=${subject} | ${err?.message || err}`,
    });
    return { sent: false, error: err?.message || "Failed to send email" };
  }
}

export async function notifyUsersByEmail({
  userIds,
  subject,
  message,
  link,
}: {
  userIds: string[];
  subject: string;
  message: string;
  link?: string;
}) {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { sent: false, skipped: true };

  const users = await prisma.tbm_user.findMany({
    where: {
      id: { in: uniqueIds },
      is_deleted: false,
      is_active: true,
      email: { not: null },
    },
    select: { email: true },
  });

  const emails = users
    .map((u) => u.email?.trim())
    .filter((e): e is string => Boolean(e && e.includes("@")));

  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message);
  const actionUrl = link ? `${ENV.FRONTEND_URL}${link}` : ENV.FRONTEND_URL;
  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #1f2937;">
      <h3 style="margin-bottom: 8px;">${safeSubject}</h3>
      <p style="margin-bottom: 16px;">${safeMessage}</p>
      <p>
        <a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:8px 16px;background:#1d4ed8;color:#ffffff;text-decoration:none;border-radius:4px;">
          Buka Sistem SEPAKAT Polibatam
        </a>
      </p>
    </div>
  `;

  return await sendNotificationEmail({
    to: emails,
    subject: `[Polibatam-Surat] ${subject}`,
    html,
    text: `${subject}\n\n${message}\n\nBuka: ${actionUrl}`,
  });
}
