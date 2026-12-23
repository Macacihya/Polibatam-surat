import { Prisma, tbm_user } from "@prisma/client";
import prisma from "../../lib/prisma";
import { PolibatamBiodata, PolibatamResponseBiodata, User } from "../../types";
import { PolibatamAct } from "../../lib/polibatam";
import { polibatamInstance } from "../../utils/axios";
import { USER_ROLE, USER_ROLES, normalizeUserRole } from "../../constants";
import { normalizeStoredFilepath } from "../../utils/docx-editor";

export const PUBLIC_USER_SELECT = {
  id: true,
  nip: true,
  nama: true,
  unit: true,
  staff: true,
} as const;

export function pickPublicUser<T extends Record<string, any> | null | undefined>(
  u: T
) {
  if (!u) return u;
  return {
    id: u.id,
    nip: u.nip,
    nama: u.nama,
    unit: u.unit,
    staff: u.staff,
  };
}

class UserRepository {
  async fetchAdmins() {
    return await prisma.tbm_user
      .findMany({
        where: { OR: [{ is_admin: true }, { role: USER_ROLE.ADMIN }] },
      })
      .then((users) => users.map((user) => user.nip));
  }

  async bulkStore(users: tbm_user[]) {
    for (const user of users) {
      if (!user.nip) continue;

      const {
        role: _omitRole,
        is_admin: _omitAdmin,
        is_active: _omitActive,
        tte_link: _omitTte,
        ...profileFields
      } = user;
      await prisma.tbm_user.upsert({
        where: { nip: user.nip },
        update: profileFields,
        create: user,
      });
    }
  }

  async checkOrInsertUser({
    nip,
    secretkey,
  }: {
    nip: string;
    secretkey: string;
  }) {
    const user = await prisma.tbm_user.findFirst({
      where: { nip },
    });

    if (!user) {
      const biodataResponse: PolibatamResponseBiodata = await polibatamInstance(
        {
          method: "POST",
          data: {
            act: PolibatamAct.GetBiodata,
            secretkey: secretkey,
          },
        }
      );

      console.log(biodataResponse);

      return await prisma.tbm_user.create({
        data: {
          id: biodataResponse.data.id,
          nip: biodataResponse.data.id,
          nama: biodataResponse.data.nama,
          email: biodataResponse.data.email,
          is_admin: false,
        },
      });
    }

    if (user.is_deleted || user.is_active === false) {
      throw new Error("Akun pengguna tidak aktif.");
    }

    return {
      ...user,
      role: normalizeUserRole(user),
    };
  }

  async FetchUser({
    search,
    page = 1,
    page_size = 10,
    is_active,
    publicOnly = false,
  }: {
    search?: string;
    page?: number;
    page_size?: number;
    is_active?: boolean;
    publicOnly?: boolean;
  }) {
    return await prisma.$transaction(async (tx) => {
      const where: Prisma.tbm_userWhereInput = {
        is_deleted: false,
        ...(typeof is_active === "boolean" && { is_active }),
        ...(search && {
          OR: [
            { nip: { contains: search, mode: "insensitive" } },
            { nama: { contains: search, mode: "insensitive" } },
            ...(!publicOnly
              ? [{ email: { contains: search, mode: "insensitive" as const } }]
              : []),
          ],
        }),
      };

      const results = await tx.tbm_user.findMany({
        where,
        ...(publicOnly && { select: PUBLIC_USER_SELECT }),
        orderBy: { nama: "asc" },
        take: page_size,
        skip: (page - 1) * page_size,
      });

      const count = await tx.tbm_user.count({ where });

      return {
        data: results,
        pagination: {
          page,
          page_size,
          total_items: count,
          total_pages: Math.ceil(count / page_size),
        },
      };
    });
  }

  async FetchUserByNIP(nip: string) {
    return await prisma.tbm_user.findFirst({
      where: {
        OR: [{ nip }, { id: nip }],
        is_deleted: false,
      },
    });
  }

  async CreateUser(data: {
    nip: string;
    nama: string;
    email?: string;
    gelar_dpn?: string;
    gelar_blk?: string;
    unit?: string;
    staff?: string;
    status_karyawan?: string;
    role?: string;
    is_active?: boolean;
  }) {
    const nip = (data.nip || "").trim();
    const nama = (data.nama || "").trim();
    if (!nip || !nama) {
      throw new Error("NIP dan Nama pengguna wajib diisi.");
    }

    const existing = await prisma.tbm_user.findFirst({
      where: { OR: [{ nip }, { id: nip }] },
    });
    if (existing && !existing.is_deleted) {
      throw new Error(`Pengguna dengan NIP "${nip}" sudah terdaftar.`);
    }

    const requestedRole = (data.role || USER_ROLE.PEGAWAI).toUpperCase();
    if (!USER_ROLES.includes(requestedRole)) {
      throw new Error(`Role tidak valid. Pilihan: ${USER_ROLES.join(", ")}`);
    }

    const payload = {
      id: nip,
      nip,
      nama,
      email: data.email || null,
      gelar_dpn: data.gelar_dpn || null,
      gelar_blk: data.gelar_blk || null,
      unit: data.unit || null,
      staff: data.staff || null,
      status_karyawan: data.status_karyawan || null,
      role: requestedRole,
      is_admin: requestedRole === USER_ROLE.ADMIN,
      is_active: data.is_active ?? true,
      is_deleted: false,
    };

    if (existing && existing.is_deleted) {
      return await prisma.tbm_user.update({
        where: { id: existing.id },
        data: payload,
      });
    }

    return await prisma.tbm_user.create({ data: payload });
  }

  async UpdateUser(
    idOrNip: string,
    data: {
      nama?: string;
      email?: string;
      gelar_dpn?: string;
      gelar_blk?: string;
      unit?: string;
      staff?: string;
      status_karyawan?: string;
      role?: string;
      is_active?: boolean;
    }
  ) {
    const existing = await prisma.tbm_user.findFirst({
      where: { OR: [{ id: idOrNip }, { nip: idOrNip }], is_deleted: false },
    });
    if (!existing) throw new Error("Pengguna tidak ditemukan.");

    let roleUpdate: { role?: string; is_admin?: boolean } = {};
    if (data.role !== undefined && data.role !== null && String(data.role).trim() !== "") {
      const normalized = String(data.role).trim().toUpperCase();
      if (!USER_ROLES.includes(normalized)) {
        throw new Error(`Role tidak valid. Pilihan: ${USER_ROLES.join(", ")}`);
      }
      roleUpdate = {
        role: normalized,
        is_admin: normalized === USER_ROLE.ADMIN,
      };
    }

    return await prisma.tbm_user.update({
      where: { id: existing.id },
      data: {
        ...(data.nama !== undefined && { nama: data.nama.trim() }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.gelar_dpn !== undefined && { gelar_dpn: data.gelar_dpn }),
        ...(data.gelar_blk !== undefined && { gelar_blk: data.gelar_blk }),
        ...(data.unit !== undefined && { unit: data.unit }),
        ...(data.staff !== undefined && { staff: data.staff }),
        ...(data.status_karyawan !== undefined && { status_karyawan: data.status_karyawan }),
        ...(data.is_active !== undefined && { is_active: Boolean(data.is_active) }),
        ...roleUpdate,
      },
    });
  }

  async DeleteUser(idOrNip: string, actorId?: string) {
    const existing = await prisma.tbm_user.findFirst({
      where: { OR: [{ id: idOrNip }, { nip: idOrNip }], is_deleted: false },
    });
    if (!existing) throw new Error("Pengguna tidak ditemukan.");
    if (actorId && existing.id === actorId) {
      throw new Error("Anda tidak dapat menghapus atau menonaktifkan akun Anda sendiri.");
    }

    return await prisma.tbm_user.update({
      where: { id: existing.id },
      data: {
        is_active: false,
        is_deleted: true,
      },
    });
  }

  Upsert = async (data: PolibatamBiodata) => {
    const user = await prisma.tbm_user.findFirst({
      where: { id: data.id },
    });

    if (!user) {
      return await prisma.tbm_user.create({
        data: {
          id: data.id,
          nip: data.id,
          nama: data.nama,
          email: data.email,
          is_admin: false,
        },
      });
    }

    return {
      ...user,
      role: normalizeUserRole(user),
    };
  };

  async ToggleUserRole(nip: string, role?: string) {
    return await prisma.$transaction(async (tx) => {
      const user = await tx.tbm_user.findFirst({
        where: { nip, is_deleted: false },
      });

      if (!user) throw new Error("User not found");

      let nextRole: string;
      let nextIsAdmin: boolean;

      if (role !== undefined && role !== null && String(role).trim() !== "") {
        const normalized = String(role).trim().toUpperCase();
        if (!USER_ROLES.includes(normalized)) {
          throw new Error(
            `Role tidak valid. Pilihan yang didukung: ${USER_ROLES.join(", ")}`
          );
        }
        nextRole = normalized;
        nextIsAdmin = normalized === USER_ROLE.ADMIN;
      } else {
        nextIsAdmin = !user.is_admin;
        nextRole = nextIsAdmin ? USER_ROLE.ADMIN : USER_ROLE.PEGAWAI;
      }

      return await tx.tbm_user.update({
        where: { id: user.id },
        data: {
          is_admin: nextIsAdmin,
          role: nextRole,
        },
      });
    });
  }

  async UpdateMyProfile(
    userId: string,
    data: {
      tte_link?: string | null;
      email?: string | null;
      line_number?: string | null;
    }
  ) {
    const existing = await prisma.tbm_user.findFirst({
      where: { id: userId, is_deleted: false },
    });
    if (!existing) throw new Error("Pengguna tidak ditemukan.");

    let normalizedTte: string | null | undefined = undefined;
    if (data.tte_link !== undefined) {
      const raw = data.tte_link === null ? "" : String(data.tte_link).trim();
      if (!raw) {
        normalizedTte = null;
      } else if (raw.includes("/repository/")) {
        normalizedTte = normalizeStoredFilepath(raw);
      } else if (/^https?:\/\//i.test(raw)) {
        try {
          new URL(raw);
          normalizedTte = raw;
        } catch {
          throw new Error(
            "Format link TTE tidak valid (harus berupa URL http/https yang sah)."
          );
        }
      } else {
        normalizedTte = normalizeStoredFilepath(raw);
      }
    }

    return await prisma.tbm_user.update({
      where: { id: existing.id },
      data: {
        ...(normalizedTte !== undefined && { tte_link: normalizedTte }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.line_number !== undefined && { line_number: data.line_number }),
      },
    });
  }
}

export default new UserRepository();
