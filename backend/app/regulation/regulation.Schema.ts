import { z } from "zod";

const parseOptionalBool = (val: unknown): boolean | undefined => {
  if (val === undefined || val === null || val === "") return undefined;
  if (typeof val === "boolean") return val;
  const s = String(val).trim().toLowerCase();
  if (["true", "1", "yes"].includes(s)) return true;
  if (["false", "0", "no"].includes(s)) return false;
  return undefined;
};

export const RegulationSchema = z.object({
  filepath: z.string().nullable().optional(),
  remove_file: z.preprocess(parseOptionalBool, z.boolean().optional()),
  title: z.string().min(1, "Regulation must be at least 1 character long"),
});

export const RegulationBulkSchema = z.array(RegulationSchema);

export type RegulationSchema = z.infer<typeof RegulationSchema>;
export type RegulationBulkSchema = z.infer<typeof RegulationBulkSchema>;
