export * from "./env";
export * from "./submission";

export const MONTHS = [
  { id: 1, name: "January" },
  { id: 2, name: "February" },
  { id: 3, name: "March" },
  { id: 4, name: "April" },
  { id: 5, name: "May" },
  { id: 6, name: "June" },
  { id: 7, name: "July" },
  { id: 8, name: "August" },
  { id: 9, name: "September" },
  { id: 10, name: "October" },
  { id: 11, name: "November" },
  { id: 12, name: "December" },
];

export const USER_ROLE = {
  ADMIN: "ADMIN",
  STAFF_TU: "STAFF_TU",
  VERIFIKATOR: "VERIFIKATOR",
  PIMPINAN: "PIMPINAN",
  PEGAWAI: "PEGAWAI",
} as const;

export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export const USER_ROLES: string[] = Object.values(USER_ROLE);

export function normalizeUserRole(user?: { is_admin?: boolean; role?: string | null } | null): UserRole {
  if (!user) return USER_ROLE.PEGAWAI;
  if (user.is_admin) return USER_ROLE.ADMIN;
  const upper = (user.role || "").toUpperCase();
  if (USER_ROLES.includes(upper)) return upper as UserRole;
  return USER_ROLE.PEGAWAI;
}

export function isAdminUser(user?: { is_admin?: boolean; role?: string | null } | null): boolean {
  return Boolean(user?.is_admin) || normalizeUserRole(user) === USER_ROLE.ADMIN;
}

export const NUM_ALPHABET = [
  "KESATU",
  "KEDUA",
  "KETIGA",
  "KEEMPAT",
  "KELIMA",
  "KEENAM",
  "KETUJUH",
  "KEDELAPAN",
  "KESEMBILAN",
  "KESEPULUH",
];
