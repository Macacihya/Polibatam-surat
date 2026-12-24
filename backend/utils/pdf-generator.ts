import fs from "fs";
import path from "path";
import * as cheerio from "cheerio";
import PDFDocument from "pdfkit";
import puppeteer from "puppeteer-core";
import { docxToHtml, replaceNumberPlaceholders, resolvePublicDocxPath } from "./docx-editor";

const PUBLIC_ROOT = path.resolve(process.cwd(), "public");
const PDF_DIR = path.join(PUBLIC_ROOT, "pdf");

function findBrowserExecutable(): string | undefined {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter((p): p is string => Boolean(p));

  return candidates.find((p) => fs.existsSync(p));
}

export function sanitizePdfHtml(html: string): string {
  return String(html || "")
    .replace(/<(script|iframe|object|embed|link|meta|base|form)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|iframe|object|embed|link|meta|base|form)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|file):[^"']*\2/gi, '$1=$2#$2');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildPrintableHtml(params: {
  title: string;
  code: string;
  type: string;
  dateText: string;
  bodyHtml: string;
  signerName: string;
  signerNip: string;
  signerRole?: string;
  tteLink?: string | null;
  qrDataUrl: string;
}): string {
  const {
    title,
    code,
    type,
    dateText,
    bodyHtml,
    signerName,
    signerNip,
    signerRole,
    tteLink,
    qrDataUrl,
  } = params;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 20mm; }
    body {
      font-family: "Times New Roman", Georgia, serif;
      font-size: 11.5pt;
      line-height: 1.5;
      color: #111827;
      margin: 0;
    }
    .doc-meta {
      border-bottom: 1.5px solid #111827;
      padding-bottom: 8px;
      margin-bottom: 16px;
      font-size: 10pt;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }
    .doc-body table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0;
    }
    .doc-body th, .doc-body td {
      border: 1px solid #4b5563;
      padding: 5px 8px;
      vertical-align: top;
    }
    .doc-body p { margin: 0 0 6px 0; }
    .signature-block {
      margin-top: 28px;
      page-break-inside: avoid;
      display: flex;
      justify-content: flex-end;
    }
    .signature-box {
      width: 280px;
      text-align: left;
      font-size: 10.5pt;
    }
    .qr-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 8px 0;
      padding: 6px;
      border: 1px solid #d1d5db;
      border-radius: 4px;
    }
    .qr-row img {
      width: 84px;
      height: 84px;
      flex-shrink: 0;
    }
    .qr-caption {
      font-size: 8.5pt;
      color: #374151;
      line-height: 1.3;
      word-break: break-word;
    }
  </style>
</head>
<body>
  <div class="doc-meta">
    <div><strong>Jenis:</strong> ${escapeHtml(type)} &nbsp;|&nbsp; <strong>Nomor:</strong> ${escapeHtml(code)}</div>
    <div><strong>Tanggal Terbit:</strong> ${escapeHtml(dateText)}</div>
  </div>
  <div class="doc-body">
    ${bodyHtml || `<h3 style="text-align:center;">${escapeHtml(title)}</h3>`}
  </div>
  <div class="signature-block">
    <div class="signature-box">
      <div>Batam, ${escapeHtml(dateText)}</div>
      <div>${escapeHtml(signerRole || "Pejabat Penandatangan")}</div>
      <div class="qr-row">
        <img src="${qrDataUrl}" alt="QR Verifikasi TTE" />
        <div class="qr-caption">
          <div><strong>Ditandatangani secara elektronik</strong></div>
          <div>${escapeHtml(signerName)}</div>
          <div>NIK/NIP: ${escapeHtml(signerNip)}</div>
          ${tteLink ? `<div>TTE: ${escapeHtml(tteLink)}</div>` : ""}
        </div>
      </div>
      <div style="font-weight: bold;">${escapeHtml(signerName)}</div>
      <div>NIP/NIK. ${escapeHtml(signerNip)}</div>
    </div>
  </div>
</body>
</html>`;
}

async function fallbackPdfKit(params: {
  outputPath: string;
  title: string;
  code: string;
  type: string;
  dateText: string;
  bodyHtml: string;
  signerName: string;
  signerNip: string;
  tteLink?: string | null;
  qrFilePath: string;
}) {
  const $ = cheerio.load(sanitizePdfHtml(params.bodyHtml || ""));
  const lines: string[] = [];
  $("h1,h2,h3,h4,p,li,tr").each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, " ").trim();
    if (txt) lines.push(txt);
  });

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const stream = fs.createWriteStream(params.outputPath);
    doc.pipe(stream);

    doc.fontSize(10).text(`${params.type} | No: ${params.code} | Tanggal: ${params.dateText}`);
    doc.moveDown(0.5);
    doc.fontSize(13).text(params.title, { align: "center" });
    doc.moveDown(1);

    doc.fontSize(10.5);
    if (lines.length > 0) {
      for (const line of lines) {
        doc.text(line, { align: "left" });
        doc.moveDown(0.35);
      }
    } else {
      doc.text(params.title);
    }

    doc.moveDown(1.5);
    if (fs.existsSync(params.qrFilePath)) {
      doc.image(params.qrFilePath, { width: 85 });
    }
    doc.moveDown(0.3);
    doc.fontSize(9.5).text(`Ditandatangani secara elektronik oleh: ${params.signerName}`);
    doc.text(`NIK/NIP: ${params.signerNip}`);
    if (params.tteLink) doc.text(`Link TTE: ${params.tteLink}`);

    doc.end();
    stream.on("finish", () => resolve());
    stream.on("error", reject);
  });
}

export async function generateOfficialPdf(params: {
  outputFilename?: string;
  title: string;
  code: string;
  type: string;
  dateText: string;
  bodyHtml?: string | null;
  docxFilepath?: string | null;
  signerName: string;
  signerNip: string;
  signerRole?: string;
  tteLink?: string | null;
  qrDataUrl: string;
  qrFilePath: string;
}): Promise<{ pdfFilePath: string; pdfRelativePath: string }> {
  if (!fs.existsSync(PDF_DIR)) {
    fs.mkdirSync(PDF_DIR, { recursive: true });
  }

  let bodyHtml = (params.bodyHtml || "").trim();
  if (!bodyHtml && params.docxFilepath) {
    const absDocx = resolvePublicDocxPath(params.docxFilepath);
    if (fs.existsSync(absDocx) && absDocx.toLowerCase().endsWith(".docx")) {
      bodyHtml = docxToHtml(absDocx, {
        title: params.title.toUpperCase(),
        date: params.dateText,
        code: params.code,
      });
    }
  }

  if (bodyHtml && params.code && params.code !== "-") {
    bodyHtml = replaceNumberPlaceholders(bodyHtml, params.code, {
      escapeHtml: true,
    });
  }

  const safeName = (params.outputFilename || `DOC-${Date.now()}.pdf`).replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );
  const finalName = safeName.toLowerCase().endsWith(".pdf")
    ? safeName
    : `${safeName}.pdf`;
  const pdfFilePath = path.join(PDF_DIR, finalName);
  const pdfRelativePath = `pdf/${finalName}`;

  const browserPath = findBrowserExecutable();
  if (browserPath) {
    try {
      const fullHtml = buildPrintableHtml({
        title: params.title,
        code: params.code,
        type: params.type,
        dateText: params.dateText,
        bodyHtml: sanitizePdfHtml(bodyHtml),
        signerName: params.signerName,
        signerNip: params.signerNip,
        signerRole: params.signerRole,
        tteLink: params.tteLink,
        qrDataUrl: params.qrDataUrl,
      });

      const launchArgs =
        process.env.PUPPETEER_NO_SANDBOX === "true" ||
        process.env.PUPPETEER_DISABLE_SANDBOX === "true"
          ? ["--no-sandbox", "--disable-setuid-sandbox"]
          : [];
      const browser = await puppeteer.launch({
        executablePath: browserPath,
        headless: true,
        args: launchArgs,
      });
      try {
        const page = await browser.newPage();
        await page.setJavaScriptEnabled(false);
        await page.setRequestInterception(true);
        page.on("request", (req) => {
          const url = req.url();
          if (url.startsWith("data:") || url === "about:blank") {
            return req.continue();
          }
          return req.abort();
        });
        await page.setContent(fullHtml, { waitUntil: "load" });
        await page.pdf({
          path: pdfFilePath,
          format: "A4",
          printBackground: true,
          margin: { top: "20mm", right: "20mm", bottom: "20mm", left: "20mm" },
        });
      } finally {
        await browser.close();
      }

      return { pdfFilePath, pdfRelativePath };
    } catch (err) {
      console.warn("Puppeteer PDF fallback to pdfkit:", err);
    }
  }

  await fallbackPdfKit({
    outputPath: pdfFilePath,
    title: params.title,
    code: params.code,
    type: params.type,
    dateText: params.dateText,
    bodyHtml,
    signerName: params.signerName,
    signerNip: params.signerNip,
    tteLink: params.tteLink,
    qrFilePath: params.qrFilePath,
  });

  return { pdfFilePath, pdfRelativePath };
}
