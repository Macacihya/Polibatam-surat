import { z } from "zod";

const parseFormBoolean = (val: unknown): boolean | undefined => {
  if (val === undefined || val === null || val === "") return undefined;
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  const normalized = String(val).trim().toLowerCase();
  if (["true", "1", "yes"].includes(normalized)) return true;
  if (["false", "0", "no"].includes(normalized)) return false;
  return undefined;
};

export const SubmissionStatus = {
  DRAFT: "DRAFT",
  POSTED: "POSTED",
  REVISION: "REVISION",
  APPROVED: "APPROVED",
  PUBLISHED: "PUBLISHED",
  REJECTED: "REJECTED",
} as const;

export const SubmissionSchema = z.object({
  title: z.string().min(1, "Title is required"),
  type: z.string().min(1, "Type is required"),
  filepath: z.string().optional(),
  pickup_plan: z.coerce.date().optional(),

  template_id: z.string().optional(),
  template_values: z.any().optional(),
  document_source: z.string().optional(),
  editor_content: z.string().optional(),



  list_consider: z.array(z.string()).default([]),
  list_observe: z.array(z.string()).default([]),
  list_decide: z.array(z.string()).default([]),

  remarks: z.string().optional(),

  is_attachment: z.preprocess(
    (v) => parseFormBoolean(v) ?? false,
    z.boolean()
  ).default(false),
  filepath_attachment: z.string().optional(),
  attachments: z
    .array(
      z.object({
        id: z.string().optional(),
        filename: z.string().optional(),
        filepath: z.string(),
      })
    )
    .optional()
    .default([]),
  keep_attachment_ids: z.array(z.string()).optional(),

  status: z
    .enum([SubmissionStatus.DRAFT, SubmissionStatus.POSTED])
    .default(SubmissionStatus.POSTED),

  groups: z.array(z.string()).default([]),
  users: z.array(z.string()).default([]),
  units: z.array(z.string()).default([]),
});

export type SubmissionSchema = z.infer<typeof SubmissionSchema>;

export const SubmissionPublishSchema = z.object({
  filepath: z.string().optional().default(""),
  title: z.string().min(1, "Title is required"),
  type: z.string().optional(),
  code: z.string().optional(),
  auto_number: z.preprocess(parseFormBoolean, z.boolean().optional()),
  date: z.coerce.date(),

  groups: z.array(z.string()).default([]),
  users: z.array(z.string()).default([]),
  units: z.array(z.string()).default([]),
});

export type SubmissionPublishSchema = z.infer<typeof SubmissionPublishSchema>;

export const DEFAULT_VERIFICATION_STAGES = [
  { stage: 1, name: "Verifikasi Administrasi", role: "Administrasi" },
  { stage: 2, name: "Verifikasi Wakil Direktur", role: "Wakil Direktur" },
  { stage: 3, name: "Pengesahan Direktur", role: "Direktur" },
] as const;

export const AssignVerifiersSchema = z.object({
  verifiers: z
    .array(
      z.object({
        stage: z.number().int().min(1).max(3),
        stage_name: z.string().optional(),
        verifier_id: z.string().min(1, "Verifier is required"),
      })
    )
    .min(1, "Minimal 1 verifikator harus dipilih")
    .max(3, "Maksimal 3 tahap verifikasi")
    .refine(
      (verifiers) => {
        const stages = verifiers.map((v) => v.stage);
        return new Set(stages).size === stages.length;
      },
      {
        message: "Tahap verifikasi tidak boleh duplikat.",
      }
    )
    .refine(
      (verifiers) => {
        const stages = verifiers.map((v) => v.stage).sort((a, b) => a - b);
        return stages.every((st, idx) => st === idx + 1);
      },
      {
        message:
          "Tahap verifikasi harus berurutan dimulai dari Tahap 1 (Administrasi).",
      }
    ),
});

export type AssignVerifiersSchema = z.infer<typeof AssignVerifiersSchema>;

export const ReplaceStageVerifierSchema = z.object({
  stage: z.coerce.number().int().min(1).max(3),
  verifier_id: z.string().min(1, "Verifikator pengganti wajib dipilih"),
});

export type ReplaceStageVerifierSchema = z.infer<
  typeof ReplaceStageVerifierSchema
>;

export const VerifySubmissionSchema = z.object({
  action: z.enum(["APPROVE", "REVISION", "REJECT"]),
  remarks: z.string().optional(),
  stage: z.coerce.number().int().min(1).max(3).optional(),
}).refine(
  (data) => {
    if (
      (data.action === "REJECT" || data.action === "REVISION") &&
      (!data.remarks || data.remarks.trim() === "")
    ) {
      return false;
    }
    return true;
  },
  {
    message: "Catatan revisi atau alasan penolakan wajib diisi.",
    path: ["remarks"],
  }
);

export type VerifySubmissionSchema = z.infer<typeof VerifySubmissionSchema>;

export const DraftDocumentSchema = z.object({
  html: z.string().min(1, "Konten dokumen tidak boleh kosong."),
  template_id: z.string().optional(),
  base_filepath: z.string().optional(),
  existing_filepath: z.string().optional(),
});

export type DraftDocumentSchema = z.infer<typeof DraftDocumentSchema>;
