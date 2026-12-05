import prisma from "../../lib/prisma";

export const DEFAULT_DOCUMENT_TYPES = [
  { code: "SK_HONOR", name: "SK Honor", description: "Surat Keputusan dengan honorarium" },
  { code: "SK_NON_HONOR", name: "SK Non-Honor", description: "Surat Keputusan tanpa honorarium" },
  { code: "PERDIR", name: "Perdir", description: "Peraturan Direktur Politeknik Negeri Batam" },
  { code: "SURAT_TUGAS", name: "Surat Tugas", description: "Surat Tugas Pegawai/Dosen" },
  { code: "SURAT_KEPUTUSAN", name: "Surat Keputusan", description: "Surat Keputusan Umum" },
];

class DocumentTypeRepository {
  async seedDefaults() {
    const count = await prisma.tbm_document_type.count();
    if (count > 0) return;

    for (const item of DEFAULT_DOCUMENT_TYPES) {
      await prisma.tbm_document_type.upsert({
        where: { code: item.code },
        update: {},
        create: item,
      });
    }
  }

  async fetchAll(filter: { search?: string; is_active?: boolean } = {}) {
    await this.seedDefaults();

    const where: any = { is_deleted: false };
    if (filter.search) {
      where.OR = [
        { code: { contains: filter.search, mode: "insensitive" } },
        { name: { contains: filter.search, mode: "insensitive" } },
      ];
    }
    if (typeof filter.is_active === "boolean") {
      where.is_active = filter.is_active;
    }

    return await prisma.tbm_document_type.findMany({
      where,
      orderBy: { name: "asc" },
    });
  }

  async fetchById(id: string) {
    const item = await prisma.tbm_document_type.findFirst({
      where: { id, is_deleted: false },
    });
    if (!item) throw new Error("Jenis naskah dinas tidak ditemukan.");
    return item;
  }

  async store(data: { code: string; name: string; description?: string; is_active?: boolean }) {
    const code = (data.code || "").trim().toUpperCase().replace(/\s+/g, "_");
    const name = (data.name || "").trim();
    if (!code || !name) throw new Error("Kode dan nama jenis naskah wajib diisi.");

    const existing = await prisma.tbm_document_type.findFirst({
      where: { OR: [{ code }, { name }] },
    });
    if (existing && !existing.is_deleted) {
      throw new Error(`Jenis naskah dengan kode "${code}" atau nama "${name}" sudah ada.`);
    }

    if (existing && existing.is_deleted) {
      return await prisma.tbm_document_type.update({
        where: { id: existing.id },
        data: {
          code,
          name,
          description: data.description || null,
          is_active: data.is_active ?? true,
          is_deleted: false,
        },
      });
    }

    return await prisma.tbm_document_type.create({
      data: {
        code,
        name,
        description: data.description || null,
        is_active: data.is_active ?? true,
      },
    });
  }

  async update(
    id: string,
    data: { code?: string; name?: string; description?: string; is_active?: boolean }
  ) {
    const existing = await this.fetchById(id);

    const nextCode = data.code !== undefined ? data.code.trim().toUpperCase().replace(/\s+/g, "_") : existing.code;
    const nextName = data.name !== undefined ? data.name.trim() : existing.name;
    if (!nextCode || !nextName) throw new Error("Kode dan nama jenis naskah tidak boleh kosong.");

    const dup = await prisma.tbm_document_type.findFirst({
      where: {
        id: { not: id },
        OR: [{ code: nextCode }, { name: nextName }],
      },
    });
    if (dup) throw new Error("Kode atau nama jenis naskah sudah digunakan.");

    return await prisma.tbm_document_type.update({
      where: { id },
      data: {
        code: nextCode,
        name: nextName,
        ...(data.description !== undefined && { description: data.description }),
        ...(data.is_active !== undefined && { is_active: Boolean(data.is_active) }),
      },
    });
  }

  async destroy(id: string) {
    await this.fetchById(id);
    return await prisma.tbm_document_type.update({
      where: { id },
      data: { is_deleted: true, is_active: false },
    });
  }
}

export default new DocumentTypeRepository();
