import { Prisma } from "@prisma/client";
import prisma from "../../lib/prisma";

class Repository {
  async bulkStore(data: Prisma.tbm_unitCreateInput[]) {
    return await prisma.tbm_unit.createMany({
      data,
      skipDuplicates: true,
    });
  }

  async fetch({
    search,
    page = 1,
    page_size = 10,
  }: {
    search?: string;

    page?: number;
    page_size?: number;
  }) {
    return await prisma.$transaction(async (tx) => {
      const where: Prisma.tbm_unitWhereInput = {
        is_deleted: false,

        ...(search && {
          OR: [{ name: { contains: search, mode: "insensitive" } }],
        }),
      };

      const count = await tx.tbm_unit.count({ where });

      const data = await tx.tbm_unit.findMany({
        where,
        include: { leader: true },
        orderBy: { name: "asc" },
        skip: (page - 1) * page_size,
        take: page_size,
      });

      return {
        data: data,
        pagination: {
          page,
          page_size,
          total_items: count,
          total_pages: Math.ceil(count / page_size),
        },
      };
    });
  }

  async fetchOne({ id }: { id: string }) {
    return await prisma.tbm_unit.findFirst({
      where: { id, is_deleted: false },
      include: { leader: true },
    });
  }

  private async resolveLeaderId(leaderIdOrNip?: string | null): Promise<string | null> {
    if (!leaderIdOrNip || String(leaderIdOrNip).trim() === "") return null;
    const key = String(leaderIdOrNip).trim();
    const user = await prisma.tbm_user.findFirst({
      where: { OR: [{ id: key }, { nip: key }], is_deleted: false },
    });
    if (!user) throw new Error(`Pegawai kepala unit (${key}) tidak ditemukan.`);
    return user.id;
  }

  async create(data: { name: string; leader_id?: string | null }) {
    const name = (data.name || "").trim();
    if (!name) throw new Error("Nama unit wajib diisi.");

    const existing = await prisma.tbm_unit.findUnique({ where: { name } });
    if (existing && !existing.is_deleted) {
      throw new Error(`Unit "${name}" sudah terdaftar.`);
    }

    const leader_id = await this.resolveLeaderId(data.leader_id);

    if (existing && existing.is_deleted) {
      return await prisma.tbm_unit.update({
        where: { id: existing.id },
        data: { leader_id, is_deleted: false, updated_at: new Date() },
        include: { leader: true },
      });
    }

    return await prisma.tbm_unit.create({
      data: { name, leader_id },
      include: { leader: true },
    });
  }

  async update(id: string, data: { name?: string; leader_id?: string | null }) {
    const existing = await prisma.tbm_unit.findFirst({
      where: { id, is_deleted: false },
    });
    if (!existing) throw new Error("Unit tidak ditemukan.");

    let nextName = existing.name;
    if (data.name !== undefined) {
      const trimmed = data.name.trim();
      if (!trimmed) throw new Error("Nama unit tidak boleh kosong.");
      if (trimmed !== existing.name) {
        const dup = await prisma.tbm_unit.findUnique({ where: { name: trimmed } });
        if (dup && dup.id !== id) {
          throw new Error(`Unit "${trimmed}" sudah ada.`);
        }
        nextName = trimmed;
      }
    }

    const leaderUpdate =
      data.leader_id !== undefined
        ? { leader_id: await this.resolveLeaderId(data.leader_id) }
        : {};

    return await prisma.tbm_unit.update({
      where: { id },
      data: {
        name: nextName,
        ...leaderUpdate,
        updated_at: new Date(),
      },
      include: { leader: true },
    });
  }

  async destroy(id: string) {
    const existing = await prisma.tbm_unit.findFirst({
      where: { id, is_deleted: false },
    });
    if (!existing) throw new Error("Unit tidak ditemukan.");

    return await prisma.tbm_unit.update({
      where: { id },
      data: { is_deleted: true, updated_at: new Date() },
    });
  }
}

export const UnitRepository = new Repository();
