import {
  PolibatamResponseBiodata,
  PolibatamResponseLogin,
  User,
} from "../../types";
import { ErrorResponse, Ok } from "../../utils/api-response";
import { polibatamInstance } from "../../utils/axios";
import { EncryptToken } from "../../utils/jwt";
import { Request, Response } from "express";
import UserRepository from "../user/user.Repository";
import { PolibatamAct } from "../../lib/polibatam";
import { LoginSchema } from "./auth.Schema";
import prisma from "../../lib/prisma";
import { USER_ROLE, normalizeUserRole } from "../../constants";

class AuthController {
  async Login(req: Request, res: Response) {
    try {
      const data: LoginSchema = req.body;

      // Mode Dummy untuk Pengujian & Pengembangan Lokal
      const dummyAccounts: Record<string, { nip: string; nama: string; email: string; is_admin: boolean; role: string; unit: string; staff: string; status_karyawan: string }> = {
        admin: {
          nip: "admin",
          nama: "Super Administrator (Dummy)",
          email: "admin@polibatam.ac.id",
          is_admin: true,
          role: USER_ROLE.ADMIN,
          unit: "Pusat Informasi & Komputer (P3M)",
          staff: "Tenaga Kependidikan",
          status_karyawan: "PNS",
        },
        administrasi: {
          nip: "administrasi",
          nama: "Regina Administrasi, S.Sos (Dummy)",
          email: "administrasi@polibatam.ac.id",
          is_admin: true,
          role: USER_ROLE.ADMIN,
          unit: "Urusan Administrasi",
          staff: "Administrasi",
          status_karyawan: "PNS",
        },
        dosen: {
          nip: "dosen",
          nama: "Dr. Budi Santoso, M.Kom (Dummy)",
          email: "dosen@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.PEGAWAI,
          unit: "Jurusan Teknik Informatika",
          staff: "Tenaga Pendidik",
          status_karyawan: "Dosen Tetap",
        },
        budi: {
          nip: "dosen",
          nama: "Dr. Budi Santoso, M.Kom (Dummy)",
          email: "dosen@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.PEGAWAI,
          unit: "Jurusan Teknik Informatika",
          staff: "Tenaga Pendidik",
          status_karyawan: "Dosen Tetap",
        },
        budisantoso: {
          nip: "dosen",
          nama: "Dr. Budi Santoso, M.Kom (Dummy)",
          email: "dosen@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.PEGAWAI,
          unit: "Jurusan Teknik Informatika",
          staff: "Tenaga Pendidik",
          status_karyawan: "Dosen Tetap",
        },
        // Verifikator Tahap 1: Verifikasi Unit
        "198001012005": {
          nip: "198001012005",
          nama: "Ahmad Fauzi, M.T.",
          email: "ahmad@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.VERIFIKATOR,
          unit: "Jurusan Teknik Elektro",
          staff: "Tenaga Pendidik",
          status_karyawan: "PNS",
        },
        ahmad: {
          nip: "198001012005",
          nama: "Ahmad Fauzi, M.T.",
          email: "ahmad@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.VERIFIKATOR,
          unit: "Jurusan Teknik Elektro",
          staff: "Tenaga Pendidik",
          status_karyawan: "PNS",
        },
        ahmadfauzi: {
          nip: "198001012005",
          nama: "Ahmad Fauzi, M.T.",
          email: "ahmad@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.VERIFIKATOR,
          unit: "Jurusan Teknik Elektro",
          staff: "Tenaga Pendidik",
          status_karyawan: "PNS",
        },
        // Verifikator Tahap 2: Verifikasi Bagian Umum
        staff: {
          nip: "staff",
          nama: "Siti Rahmawati, S.tr.kom",
          email: "staff@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.STAFF_TU,
          unit: "Bagian Umum & Keuangan",
          staff: "Tenaga Kependidikan",
          status_karyawan: "Pegawai Tetap",
        },
        siti: {
          nip: "staff",
          nama: "Siti Rahmawati, S.tr.kom",
          email: "staff@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.STAFF_TU,
          unit: "Bagian Umum & Keuangan",
          staff: "Tenaga Kependidikan",
          status_karyawan: "Pegawai Tetap",
        },
        sitirahmawati: {
          nip: "staff",
          nama: "Siti Rahmawati, S.tr.kom",
          email: "staff@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.STAFF_TU,
          unit: "Bagian Umum & Keuangan",
          staff: "Tenaga Kependidikan",
          status_karyawan: "Pegawai Tetap",
        },
        // Verifikator Tahap 3: Verifikasi Pimpinan
        "197903032003": {
          nip: "197903032003",
          nama: "Hendra Wijaya, M.si.",
          email: "hendra@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.PIMPINAN,
          unit: "Wakil Direktur I",
          staff: "Wakil Direktur",
          status_karyawan: "PNS",
        },
        hendra: {
          nip: "197903032003",
          nama: "Hendra Wijaya, M.si.",
          email: "hendra@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.PIMPINAN,
          unit: "Wakil Direktur I",
          staff: "Wakil Direktur",
          status_karyawan: "PNS",
        },
        hendrawijaya: {
          nip: "197903032003",
          nama: "Hendra Wijaya, M.si.",
          email: "hendra@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.PIMPINAN,
          unit: "Wakil Direktur I",
          staff: "Wakil Direktur",
          status_karyawan: "PNS",
        },
        wadir: {
          nip: "197903032003",
          nama: "Hendra Wijaya, M.si.",
          email: "hendra@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.PIMPINAN,
          unit: "Wakil Direktur I",
          staff: "Wakil Direktur",
          status_karyawan: "PNS",
        },
        wakildirektur: {
          nip: "197903032003",
          nama: "Hendra Wijaya, M.si.",
          email: "hendra@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.PIMPINAN,
          unit: "Wakil Direktur I",
          staff: "Wakil Direktur",
          status_karyawan: "PNS",
        },
        direktur: {
          nip: "direktur",
          nama: "Ir. Bambang Hendrawan, S.T., M.S.M., Ph.D. (Direktur)",
          email: "direktur@polibatam.ac.id",
          is_admin: false,
          role: USER_ROLE.PIMPINAN,
          unit: "Pimpinan Politeknik Negeri Batam",
          staff: "Direktur",
          status_karyawan: "PNS",
        },
      };

      const lowerUsername = (data.username || "").trim().toLowerCase();
      if (dummyAccounts[lowerUsername]) {
        const dummy = dummyAccounts[lowerUsername];
        const { role: _omitRole, is_admin: _omitAdmin, ...profileOnly } = dummy;
        const user = await prisma.tbm_user.upsert({
          where: { nip: dummy.nip },
          update: profileOnly,
          create: {
            id: dummy.nip,
            ...dummy,
          },
        });

        if (user.is_deleted || user.is_active === false) {
          throw new Error("Akun Anda dinonaktifkan. Hubungi Administrator.");
        }

        const verifier_stages =
          user.is_admin || dummy.nip === "admin"
            ? [1, 2, 3]
            : dummy.nip === "198001012005"
            ? [1]
            : dummy.nip === "staff"
            ? [2]
            : dummy.nip === "197903032003" || dummy.nip === "wadir"
            ? [3]
            : [];

        const userWithStages = {
          ...user,
          role: normalizeUserRole(user),
          verifier_stages,
        };

        const payload = {
          user: userWithStages,
          token: EncryptToken({
            secretkey: "dummy-secretkey",
            user: userWithStages,
          }),
        };

        return await Ok({ res, data: payload, message: "Login success (Dummy Mode)" });
      }

      const loginResponse: PolibatamResponseLogin = await polibatamInstance({
        method: "POST",
        data: {
          act: PolibatamAct.Login,
          username: data.username,
          password: data.password,
        },
      });

      // Validasi jika API mengembalikan respons non-JSON atau diblokir intranet
      if (!loginResponse || typeof loginResponse !== "object") {
        throw new Error("Layanan autentikasi Polibatam tidak dapat dijangkau dari luar jaringan kampus.");
      }

      // Validasi kegagalan login dari API Polibatam
      if (loginResponse.error_code && loginResponse.error_code !== 0) {
        throw new Error(loginResponse.error_desc || "Username atau password salah.");
      }

      if (!loginResponse.data?.secretkey) {
        throw new Error("Gagal memperoleh secretkey dari API Polibatam.");
      }

      const biodataResponse: PolibatamResponseBiodata = await polibatamInstance(
        {
          method: "POST",
          data: {
            act: PolibatamAct.GetBiodata,
            secretkey: loginResponse.data.secretkey,
          },
        }
      );

      if (!biodataResponse || !biodataResponse.data) {
        throw new Error("Gagal mengambil data profil pengguna dari API Polibatam.");
      }

      if (biodataResponse.data.role === "Mahasiswa") {
        throw new Error("Akses ditolak: role Mahasiswa tidak diizinkan masuk ke sistem.");
      }

      const user = await UserRepository.checkOrInsertUser({
        nip: biodataResponse.data.id,
        secretkey: loginResponse.data.secretkey,
      });

      if (user.is_deleted || user.is_active === false) {
        throw new Error("Akun Anda dinonaktifkan. Hubungi Administrator.");
      }

      const verifier_stages =
        user.is_admin || user.nip === "admin"
          ? [1, 2, 3]
          : user.nip === "198001012005"
          ? [1]
          : user.nip === "staff"
          ? [2]
          : user.nip === "197903032003" || user.nip === "wadir"
          ? [3]
          : [];

      const userWithStages = {
        ...user,
        role: normalizeUserRole(user),
        verifier_stages,
      };

      const payload = {
        user: userWithStages,
        token: EncryptToken({
          secretkey: loginResponse.data.secretkey,
          user: userWithStages,
        }),
      };

      return await Ok({ res, data: payload, message: "Login success" });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export default new AuthController();
