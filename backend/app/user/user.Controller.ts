import { Request, Response } from "express";
import { ErrorResponse, Ok } from "../../utils/api-response";
import { polibatamInstance } from "../../utils/axios";

import { PolibatamPegawai } from "../../types";
import UserRepository, { pickPublicUser } from "./user.Repository";
import { tbm_user } from "@prisma/client";
import { PolibatamAct } from "../../lib/polibatam";
import verificationRepository from "../verification/verification.Repository";
import { isAdminUser, normalizeUserRole } from "../../constants";

class UserController {
  async GenerateUser(req: Request, res: Response) {
    try {
      let results: PolibatamPegawai[] = [];

      const token = await polibatamInstance({
        method: "POST",
        data: {
          act: PolibatamAct.GetToken,
          secretkey: req.cookies.secretkey,
        },
      });

      const resPegawai = await polibatamInstance({
        method: "POST",
        data: {
          act: PolibatamAct.GetSemuaPegawai,
          token: token.data.token,
          limit: 1000,
        },
      });

      results = resPegawai.data;
      if (!results) throw new Error("User data not found");

      console.log("Generated User => " + results.length);

      const admins = await UserRepository.fetchAdmins();

      const data: tbm_user[] = results.map((item) => {
        return {
          id: item.NIP,
          nip: item.NIP,
          nama: item.NAMA,
          gelar_dpn: item.GELAR_DPN,
          gelar_blk: item.GELAR_BLK,
          agama: item.AGAMA,
          email: item.EMAIL,
          sex: item.SEX,
          nomor_status_karyawan: item.NOMOR_STATUS_KARYAWAN,
          status_karyawan: item.STATUS_KARYAWAN,
          nomor_status_kontrak: item.NOMOR_STATUS_KONTRAK,
          status_kontrak: item.STATUS_KONTRAK,
          nomor_staff: item.NOMOR_STAFF,
          staff: item.STAFF,
          nomor_unit: item.NOMOR_UNIT,
          unit: item.UNIT,
          line_number: item.LINE_NUMBER,

          is_admin: admins.includes(item.NIP),
          role: admins.includes(item.NIP) ? "ADMIN" : "PEGAWAI",
          is_active: true,
          tte_link: null,
          created_at: new Date(),
          updated_at: new Date(),
          is_deleted: false,
        };
      });

      await UserRepository.bulkStore(data);

      return Ok({ res, message: "Successfully generated user" });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async GetUser(req: Request, res: Response) {
    try {
      const { search, page, page_size, is_active } = req.query;

      const result = await UserRepository.FetchUser({
        search: search ? String(search) : undefined,
        is_active:
          is_active !== undefined && is_active !== ""
            ? String(is_active) === "true"
            : undefined,

        page: page ? Number(page) : 1,
        page_size: page_size ? Number(page_size) : 10,
        publicOnly: !isAdminUser(req.cookies?.user),
      });

      return Ok({ res, data: result.data, pagination: result.pagination });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async CreateUser(req: Request, res: Response) {
    try {
      const result = await UserRepository.CreateUser(req.body);
      return Ok({ res, data: result, message: "Pengguna berhasil ditambahkan." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async UpdateUser(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const result = await UserRepository.UpdateUser(id, req.body);
      return Ok({ res, data: result, message: "Data pengguna berhasil diperbarui." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async DeleteUser(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const actor = req.cookies?.user;
      const result = await UserRepository.DeleteUser(id, actor?.id);
      return Ok({ res, data: result, message: "Pengguna berhasil dinonaktifkan/dihapus." });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async GetProfile(req: Request, res: Response) {
    try {
      const user = req.cookies.user;
      const fresh = await UserRepository.FetchUserByNIP(user.nip);
      const targetUser = fresh || user;
      const verifier_stages = await verificationRepository.GetUserVerifierStages(
        targetUser
      );
      return Ok({
        res,
        data: {
          ...targetUser,
          role: normalizeUserRole(targetUser),
          verifier_stages,
        },
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async UpdateProfile(req: Request, res: Response) {
    try {
      const user = req.cookies.user;
      const { tte_link, email, line_number } = req.body || {};
      const nextTteLink = req.file ? req.file.filename : tte_link;

      const updated = await UserRepository.UpdateMyProfile(user.id, {
        tte_link: nextTteLink,
        email,
        line_number,
      });

      return Ok({
        res,
        data: {
          ...updated,
          role: normalizeUserRole(updated),
        },
        message: "Profil dan link TTE berhasil diperbarui.",
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async GetUserByNIP(req: Request, res: Response) {
    try {
      const { id: NIP } = req.params;
      const actor = req.cookies?.user;

      const result = await UserRepository.FetchUserByNIP(NIP);
      const safeResult =
        !result || isAdminUser(actor) || result.id === actor?.id
          ? result
          : pickPublicUser(result);

      return Ok({ res, data: safeResult });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }

  async ToggleUserRole(req: Request, res: Response) {
    try {
      const { id: NIP } = req.params;
      const { role } = req.body || {};

      const result = await UserRepository.ToggleUserRole(NIP, role);

      return Ok({
        res,
        data: result,
        message: `Role pengguna berhasil diperbarui menjadi ${result.role}.`,
      });
    } catch (error) {
      return ErrorResponse({ res, error });
    }
  }
}

export default new UserController();
