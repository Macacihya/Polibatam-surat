import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";

const ROMAN_MONTHS = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
];

const DEFAULT_NUMBERING_PATTERNS = [
  { type: "SK Honor", pattern: "{no}/PL29/SK-H/{month_roman}/{year}" },
  { type: "SK Non-Honor", pattern: "{no}/PL29/SK/{month_roman}/{year}" },
  { type: "Perdir", pattern: "{no}/PL29/PERDIR/{month_roman}/{year}" },
  { type: "Surat Tugas", pattern: "{no}/PL29/ST/{month_roman}/{year}" },
  { type: "SURAT_KEPUTUSAN", pattern: "{no}/PL29/SK/{month_roman}/{year}" },
];

export function formatDocumentNumber(
  pattern: string,
  seq: number,
  type: string,
  unit?: string,
  date = new Date()
): string {
  const monthIdx = date.getMonth();
  const year = String(date.getFullYear());
  const month = String(monthIdx + 1).padStart(2, "0");
  const monthRoman = ROMAN_MONTHS[monthIdx] || "I";
  const typeCode = type
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9_-]/g, "");
  const unitCode = (unit || "UMUM")
    .toUpperCase()
    .replace(/\s+/g, "-")
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 16);

  return pattern
    .replace(/\{no\}/g, String(seq).padStart(3, "0"))
    .replace(/\{no_raw\}/g, String(seq))
    .replace(/\{type\}/g, typeCode || "SK")
    .replace(/\{unit\}/g, unitCode || "UMUM")
    .replace(/\{month\}/g, month)
    .replace(/\{month_roman\}/g, monthRoman)
    .replace(/\{year\}/g, year);
}

class NumberingRepository {
  async seedDefaults() {
    const count = await prisma.tbm_numbering_pattern.count();
    if (count > 0) return;

    const currentYear = new Date().getFullYear();
    for (const item of DEFAULT_NUMBERING_PATTERNS) {
      await prisma.tbm_numbering_pattern.upsert({
        where: { type: item.type },
        update: {},
        create: {
          type: item.type,
          pattern: item.pattern,
          last_number: 0,
          year: currentYear,
          reset_yearly: true,
          is_active: true,
        },
      });
    }
  }

  async fetchAll() {
    await this.seedDefaults();
    return await prisma.tbm_numbering_pattern.findMany({
      orderBy: { type: "asc" },
    });
  }

  async store(data: {
    type: string;
    pattern: string;
    last_number?: number;
    year?: number;
    reset_yearly?: boolean;
    is_active?: boolean;
  }) {
    const type = (data.type || "").trim();
    const pattern = (data.pattern || "").trim();
    if (!type || !pattern) {
      throw new Error("Jenis surat dan pola penomoran wajib diisi.");
    }

    const existing = await prisma.tbm_numbering_pattern.findUnique({
      where: { type },
    });
    if (existing) {
      throw new Error(`Pola penomoran untuk "${type}" sudah terdaftar.`);
    }

    return await prisma.tbm_numbering_pattern.create({
      data: {
        type,
        pattern,
        last_number: Number(data.last_number || 0),
        year: Number(data.year || new Date().getFullYear()),
        reset_yearly: data.reset_yearly ?? true,
        is_active: data.is_active ?? true,
      },
    });
  }

  async update(
    id: string,
    data: {
      type?: string;
      pattern?: string;
      last_number?: number;
      year?: number;
      reset_yearly?: boolean;
      is_active?: boolean;
    }
  ) {
    const existing = await prisma.tbm_numbering_pattern.findUnique({
      where: { id },
    });
    if (!existing) throw new Error("Pola penomoran tidak ditemukan.");

    if (data.type && data.type.trim() !== existing.type) {
      const dup = await prisma.tbm_numbering_pattern.findUnique({
        where: { type: data.type.trim() },
      });
      if (dup && dup.id !== id) {
        throw new Error(`Pola penomoran untuk "${data.type.trim()}" sudah ada.`);
      }
    }

    return await prisma.tbm_numbering_pattern.update({
      where: { id },
      data: {
        ...(data.type !== undefined && { type: data.type.trim() }),
        ...(data.pattern !== undefined && { pattern: data.pattern.trim() }),
        ...(data.last_number !== undefined && {
          last_number: Number(data.last_number),
        }),
        ...(data.year !== undefined && { year: Number(data.year) }),
        ...(data.reset_yearly !== undefined && {
          reset_yearly: Boolean(data.reset_yearly),
        }),
        ...(data.is_active !== undefined && {
          is_active: Boolean(data.is_active),
        }),
      },
    });
  }

  async destroy(id: string) {
    const existing = await prisma.tbm_numbering_pattern.findUnique({
      where: { id },
    });
    if (!existing) throw new Error("Pola penomoran tidak ditemukan.");
    return await prisma.tbm_numbering_pattern.delete({ where: { id } });
  }

  async preview(type: string, unit?: string) {
    await this.seedDefaults();
    const targetType = (type || "SURAT_KEPUTUSAN").trim();
    const currentYear = new Date().getFullYear();

    const found =
      (await prisma.tbm_numbering_pattern.findFirst({
        where: { type: targetType, is_active: true },
      })) ||
      (await prisma.tbm_numbering_pattern.findFirst({
        where: { type: "SURAT_KEPUTUSAN", is_active: true },
      }));

    const patternStr = found?.pattern || "{no}/PL29/{type}/{month_roman}/{year}";
    const baseNumber =
      found && found.reset_yearly && found.year !== currentYear
        ? 0
        : found?.last_number || 0;
    const nextNumber = baseNumber + 1;

    return {
      type: targetType,
      pattern: patternStr,
      next_number: nextNumber,
      suggested_code: formatDocumentNumber(patternStr, nextNumber, targetType, unit),
    };
  }

  async consumeNextNumber(
    tx: Prisma.TransactionClient,
    type: string,
    unit?: string
  ): Promise<{ code: string; number: number }> {
    const targetType = (type || "SURAT_KEPUTUSAN").trim();
    const currentYear = new Date().getFullYear();

    let found = await tx.tbm_numbering_pattern.findFirst({
      where: { type: targetType, is_active: true },
    });
    if (!found) {
      found = await tx.tbm_numbering_pattern.findFirst({
        where: { type: "SURAT_KEPUTUSAN", is_active: true },
      });
    }
    if (!found) {
      found = await tx.tbm_numbering_pattern.create({
        data: {
          type: targetType,
          pattern: "{no}/PL29/{type}/{month_roman}/{year}",
          last_number: 0,
          year: currentYear,
          reset_yearly: true,
          is_active: true,
        },
      });
    }

    const nextNumber =
      found.reset_yearly && found.year !== currentYear
        ? 1
        : found.last_number + 1;

    const updated = await tx.tbm_numbering_pattern.update({
      where: { id: found.id },
      data: {
        last_number: nextNumber,
        year: currentYear,
      },
    });

    return {
      number: nextNumber,
      code: formatDocumentNumber(updated.pattern, nextNumber, targetType, unit),
    };
  }
}

export default new NumberingRepository();
