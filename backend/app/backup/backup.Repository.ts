import fs from "fs";
import path from "path";
import PizZip from "pizzip";
import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";
import { ALLOWED_UPLOAD_EXTENSIONS } from "../../utils/multer";

const PUBLIC_ROOT = path.resolve(process.cwd(), "public");
const BACKUP_DIR = path.resolve(process.cwd(), "backups");

type TableConfig = {
  name: keyof typeof prisma;
  dateFields?: string[];
  nullableJsonFields?: string[];
  uniqueKeys?: string[];
  compositeUniques?: string[][];
};

// Ordered strictly root -> leaf so FK constraints remain valid during restore
const TABLE_ORDER: TableConfig[] = [
  { name: "tbm_user", dateFields: ["created_at", "updated_at"], uniqueKeys: ["nip"] },
  { name: "tbm_unit", dateFields: ["created_at", "updated_at"], uniqueKeys: ["name"] },
  { name: "tbm_document_type", dateFields: ["created_at", "updated_at"], uniqueKeys: ["code", "name"] },
  { name: "tbm_numbering_pattern", dateFields: ["created_at", "updated_at"], uniqueKeys: ["type"] },
  { name: "tbm_template", dateFields: ["created_at", "updated_at"], uniqueKeys: ["code"] },
  { name: "tbm_regulation", dateFields: ["created_at", "updated_at"] },
  { name: "tbm_group", dateFields: ["created_at", "updated_at"] },
  { name: "tbm_group_user" },
  { name: "tbm_group_unit" },
  { name: "tbm_verification_stage", dateFields: ["created_at", "updated_at"] },
  {
    name: "tbm_verification_stage_verifier",
    dateFields: ["created_at"],
    compositeUniques: [["stage_id", "user_id"]],
  },
  {
    name: "tbl_submission",
    dateFields: [
      "pickup_plan",
      "date_issue",
      "created_at",
      "updated_at",
      "drafted_at",
      "submitted_at",
      "published_at",
    ],
    nullableJsonFields: ["template_values", "list_consider", "list_observe", "list_decide"],
  },
  { name: "tbl_submission_user" },
  { name: "tbl_submission_group" },
  { name: "tbl_submission_unit" },
  { name: "tbl_submission_attachment", dateFields: ["created_at"] },
  {
    name: "tbl_submission_verification",
    dateFields: ["acted_at", "created_at", "updated_at"],
    compositeUniques: [["submission_id", "stage"]],
  },
  { name: "tbl_submission_log", dateFields: ["created_at", "updated_at"] },
  {
    name: "tbl_document_version",
    dateFields: ["created_at"],
    compositeUniques: [["submission_id", "version_number"]],
  },
  { name: "tbl_document", dateFields: ["date", "created_at", "updated_at"] },
  { name: "tbl_document_user" },
  { name: "tbl_document_group" },
  { name: "tbl_document_unit" },
  { name: "tbl_notification", dateFields: ["created_at"] },
];

function collectPublicFiles(dir: string, baseDir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const abs = path.join(dir, entry.name);
    const rel = path.relative(baseDir, abs);
    if (entry.isDirectory()) {
      if (entry.name === "backups") continue;
      collectPublicFiles(abs, baseDir, out);
    } else if (entry.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

function sanitizeRowForPrisma(row: Record<string, any>, cfg: TableConfig) {
  const out: Record<string, any> = { ...row };
  for (const field of cfg.dateFields || []) {
    if (out[field] !== null && out[field] !== undefined && out[field] !== "") {
      const parsed = new Date(out[field]);
      out[field] = Number.isNaN(parsed.getTime()) ? null : parsed;
    }
  }
  for (const field of cfg.nullableJsonFields || []) {
    if (out[field] === null) {
      out[field] = Prisma.DbNull;
    }
  }
  return out;
}

class BackupRepository {
  async exportBackup(options: { saveToDisk?: boolean } = {}) {
    const { saveToDisk = true } = options;

    const tables: Record<string, any[]> = {};
    const tableCounts: Record<string, number> = {};

    for (const cfg of TABLE_ORDER) {
      const delegate = (prisma as any)[cfg.name];
      const rows = await delegate.findMany();
      tables[String(cfg.name)] = rows;
      tableCounts[String(cfg.name)] = rows.length;
    }

    const zip = new PizZip();
    const manifest = {
      version: "1.0",
      created_at: new Date().toISOString(),
      table_counts: tableCounts,
    };

    zip.file(
      "database.json",
      JSON.stringify({ ...manifest, tables }, null, 2)
    );

    const relFiles = collectPublicFiles(PUBLIC_ROOT, PUBLIC_ROOT);
    const publicFolder = zip.folder("public");
    for (const rel of relFiles) {
      const abs = path.join(PUBLIC_ROOT, rel);
      const posixRel = rel.split(path.sep).join("/");
      publicFolder?.file(posixRel, fs.readFileSync(abs));
    }

    const buffer = zip.generate({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    }) as Buffer;

    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .replace("T", "_")
      .slice(0, 19);
    const filename = `backup-polibatam-surat-${stamp}.zip`;

    let savedPath: string | null = null;
    if (saveToDisk) {
      if (!fs.existsSync(BACKUP_DIR)) {
        fs.mkdirSync(BACKUP_DIR, { recursive: true });
      }
      savedPath = path.join(BACKUP_DIR, filename);
      fs.writeFileSync(savedPath, buffer);
    }

    return {
      filename,
      savedPath,
      buffer,
      stats: {
        tables: tableCounts,
        files_count: relFiles.length,
        size_bytes: buffer.length,
      },
    };
  }

  async restoreBackup(zipBuffer: Buffer) {
    let zip: PizZip;
    try {
      zip = new PizZip(zipBuffer);
    } catch {
      throw new Error("File backup bukan arsip .zip yang valid.");
    }

    const dbEntry = zip.file("database.json");
    if (!dbEntry) {
      throw new Error("Arsip backup tidak valid: database.json tidak ditemukan.");
    }

    let parsed: { tables?: Record<string, any[]> };
    try {
      parsed = JSON.parse(dbEntry.asText());
    } catch {
      throw new Error("Isi database.json pada arsip backup tidak valid.");
    }

    const tables = parsed?.tables;
    if (!tables || typeof tables !== "object") {
      throw new Error("Struktur data tabel pada database.json tidak valid.");
    }

    const restoredCounts: Record<string, number> = {};

    await prisma.$transaction(
      async (tx) => {
        for (const cfg of TABLE_ORDER) {
          const tableName = String(cfg.name);
          const rows = Array.isArray(tables[tableName]) ? tables[tableName] : [];
          if (rows.length === 0) {
            restoredCounts[tableName] = 0;
            continue;
          }

          const delegate = (tx as any)[cfg.name];
          let count = 0;

          for (const rawRow of rows) {
            const data = sanitizeRowForPrisma(rawRow, cfg);
            const { id, ...withoutId } = data;

            let existing =
              id !== undefined && id !== null
                ? await delegate.findUnique({ where: { id } })
                : null;

            if (!existing && cfg.uniqueKeys) {
              for (const uKey of cfg.uniqueKeys) {
                if (data[uKey] !== undefined && data[uKey] !== null) {
                  existing = await delegate.findFirst({
                    where: { [uKey]: data[uKey] },
                  });
                  if (existing) break;
                }
              }
            }

            if (!existing && cfg.compositeUniques) {
              for (const cols of cfg.compositeUniques) {
                if (cols.every((c) => data[c] !== undefined && data[c] !== null)) {
                  const whereObj = Object.fromEntries(cols.map((c) => [c, data[c]]));
                  existing = await delegate.findFirst({ where: whereObj });
                  if (existing) break;
                }
              }
            }

            if (existing) {
              await delegate.update({
                where: { id: existing.id },
                data: withoutId,
              });
            } else {
              await delegate.create({ data });
            }
            count++;
          }

          restoredCounts[tableName] = count;
        }

        await tx.$executeRawUnsafe(
          `SELECT setval(pg_get_serial_sequence('tbm_verification_stage', 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM tbm_verification_stage), 1), 1), COALESCE((SELECT MAX(id) FROM tbm_verification_stage), 0) > 0)`
        );
        await tx.$executeRawUnsafe(
          `SELECT setval(pg_get_serial_sequence('tbl_submission', 'no'), GREATEST(COALESCE((SELECT MAX(no) FROM tbl_submission), 1), 1), COALESCE((SELECT MAX(no) FROM tbl_submission), 0) > 0)`
        );
      },
      { timeout: 30000 }
    );

    // Restore files inside public/ safely (block zip-slip traversal)
    let filesRestored = 0;
    const allEntries = Object.values(zip.files);
    for (const entry of allEntries) {
      if (entry.dir || !entry.name.startsWith("public/")) continue;
      const relPosix = entry.name.slice("public/".length);
      if (!relPosix || relPosix.includes("..")) {
        throw new Error(`Path file tidak valid dalam arsip backup: ${entry.name}`);
      }

      const ext = path.extname(relPosix).toLowerCase();
      if (relPosix !== "index.html" && !ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
        continue;
      }

      const relOs = relPosix.split("/").join(path.sep);
      const targetPath = path.resolve(PUBLIC_ROOT, relOs);
      if (!targetPath.startsWith(PUBLIC_ROOT + path.sep)) {
        throw new Error(`Akses path file backup ditolak: ${entry.name}`);
      }

      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.writeFileSync(targetPath, entry.asNodeBuffer());
      filesRestored++;
    }

    return {
      restored_tables: restoredCounts,
      files_restored: filesRestored,
    };
  }
}

export default new BackupRepository();
