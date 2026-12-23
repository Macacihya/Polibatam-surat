import fs from "fs";
import path from "path";
import PizZip from "pizzip";
import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";
import { ALLOWED_UPLOAD_EXTENSIONS } from "../../utils/multer";

const PUBLIC_ROOT = path.resolve(process.cwd(), "public");
const BACKUP_DIR = path.resolve(process.cwd(), "backups");

export const MAX_BACKUP_ENTRIES = 5000;
export const MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024; // 50MB per extracted file
export const MAX_BACKUP_UNCOMPRESSED_BYTES = 500 * 1024 * 1024; // 500MB total extracted
export const MAX_BACKUP_ROWS_PER_TABLE = 100000;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MODEL_SCALAR_FIELDS = new Map<string, Set<string>>(
  Prisma.dmmf.datamodel.models.map((m) => [
    m.name,
    new Set(m.fields.filter((f) => f.kind !== "object").map((f) => f.name)),
  ])
);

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
  const allowedFields = MODEL_SCALAR_FIELDS.get(String(cfg.name));
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) {
    if (FORBIDDEN_KEYS.has(k)) {
      throw new Error(`Kolom tidak valid "${k}" pada tabel ${String(cfg.name)}.`);
    }
    if (allowedFields && !allowedFields.has(k)) {
      continue;
    }
    out[k] = v;
  }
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

  async restoreBackup(
    zipBuffer: Buffer,
    options: { prismaClient?: any; publicRoot?: string; limits?: { maxEntries?: number; maxFileBytes?: number; maxUncompressedBytes?: number; maxRowsPerTable?: number } } = {}
  ) {
    const db = options.prismaClient || prisma;
    const publicRoot = path.resolve(options.publicRoot || PUBLIC_ROOT);
    const maxEntries = options.limits?.maxEntries ?? MAX_BACKUP_ENTRIES;
    const maxFileBytes = options.limits?.maxFileBytes ?? MAX_BACKUP_FILE_BYTES;
    const maxUncompressedBytes = options.limits?.maxUncompressedBytes ?? MAX_BACKUP_UNCOMPRESSED_BYTES;
    const maxRowsPerTable = options.limits?.maxRowsPerTable ?? MAX_BACKUP_ROWS_PER_TABLE;

    let zip: PizZip;
    try {
      zip = new PizZip(zipBuffer);
    } catch {
      throw new Error("File backup bukan arsip .zip yang valid.");
    }

    const allEntries = Object.values(zip.files).filter((e) => !e.dir);
    if (allEntries.length > maxEntries) {
      throw new Error(`Arsip backup memiliki terlalu banyak file (${allEntries.length} > ${maxEntries}).`);
    }

    const dbEntry = zip.file("database.json");
    if (!dbEntry) {
      throw new Error("Arsip backup tidak valid: database.json tidak ditemukan.");
    }

    // Check actual decompressed size of database.json and every public/ file before touching DB
    let totalUncompressedBytes = 0;
    const dbBuf = dbEntry.asNodeBuffer();
    if (dbBuf.length > maxFileBytes) {
      throw new Error("Ukuran database.json melebihi batas maksimum.");
    }
    totalUncompressedBytes += dbBuf.length;
    if (totalUncompressedBytes > maxUncompressedBytes) {
      throw new Error("Total ukuran hasil ekstrak backup melebihi batas maksimum.");
    }

    let parsed: { tables?: Record<string, any[]> };
    try {
      parsed = JSON.parse(dbBuf.toString("utf8"));
    } catch {
      throw new Error("Isi database.json pada arsip backup tidak valid.");
    }

    const tables = parsed?.tables;
    if (!tables || typeof tables !== "object" || Array.isArray(tables)) {
      throw new Error("Struktur data tabel pada database.json tidak valid.");
    }

    const allowedTables = new Set(TABLE_ORDER.map((c) => String(c.name)));
    for (const key of Object.keys(tables)) {
      if (FORBIDDEN_KEYS.has(key) || !allowedTables.has(key)) {
        throw new Error(`Tabel tidak dikenal dalam backup: ${key}`);
      }
      const rows = tables[key];
      if (!Array.isArray(rows)) {
        throw new Error(`Data tabel ${key} harus berupa array.`);
      }
      if (rows.length > maxRowsPerTable) {
        throw new Error(`Jumlah baris tabel ${key} melebihi batas maksimum (${maxRowsPerTable}).`);
      }
      for (const r of rows) {
        if (!r || typeof r !== "object" || Array.isArray(r)) {
          throw new Error(`Baris tidak valid pada tabel ${key}.`);
        }
        for (const rk of Object.keys(r)) {
          if (FORBIDDEN_KEYS.has(rk)) {
            throw new Error(`Kolom tidak valid "${rk}" pada tabel ${key}.`);
          }
        }
      }
    }

    // Pre-validate and collect public/ entries before starting DB writes
    const filesToWrite: { targetPath: string; buffer: Buffer }[] = [];
    for (const entry of allEntries) {
      if (!entry.name.startsWith("public/")) continue;
      const relPosix = entry.name.slice("public/".length).replace(/\\/g, "/");
      if (
        !relPosix ||
        relPosix.includes("\0") ||
        relPosix.split("/").some((p) => p === "..")
      ) {
        throw new Error(`Path file tidak valid dalam arsip backup: ${entry.name}`);
      }
      // Skip dotfiles (e.g. .gitignore, .DS_Store) present in existing backups without aborting restore
      if (relPosix.split("/").some((p) => p.startsWith("."))) {
        continue;
      }

      const ext = path.extname(relPosix).toLowerCase();
      if (relPosix !== "index.html" && !ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
        continue;
      }

      const relOs = relPosix.split("/").join(path.sep);
      const targetPath = path.resolve(publicRoot, relOs);
      if (!targetPath.startsWith(publicRoot + path.sep)) {
        throw new Error(`Akses path file backup ditolak: ${entry.name}`);
      }

      const entryBuf = entry.asNodeBuffer();
      if (entryBuf.length > maxFileBytes) {
        throw new Error(`Ukuran file ${entry.name} melebihi batas maksimum.`);
      }
      totalUncompressedBytes += entryBuf.length;
      if (totalUncompressedBytes > maxUncompressedBytes) {
        throw new Error("Total ukuran hasil ekstrak backup melebihi batas maksimum.");
      }

      filesToWrite.push({ targetPath, buffer: entryBuf });
    }

    // Pre-sanitize all table rows before DB transaction
    const preparedTables = TABLE_ORDER.map((cfg) => {
      const tableName = String(cfg.name);
      const rows = Array.isArray(tables[tableName]) ? tables[tableName] : [];
      return {
        cfg,
        tableName,
        rows: rows.map((rawRow) => sanitizeRowForPrisma(rawRow, cfg)),
      };
    });

    const restoredCounts: Record<string, number> = {};

    await db.$transaction(
      async (tx: any) => {
        for (const { cfg, tableName, rows } of preparedTables) {
          if (rows.length === 0) {
            restoredCounts[tableName] = 0;
            continue;
          }

          const delegate = tx[cfg.name];
          let count = 0;

          for (const data of rows) {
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

    for (const item of filesToWrite) {
      fs.mkdirSync(path.dirname(item.targetPath), { recursive: true });
      fs.writeFileSync(item.targetPath, item.buffer);
    }

    return {
      restored_tables: restoredCounts,
      files_restored: filesToWrite.length,
    };
  }
}

export default new BackupRepository();
