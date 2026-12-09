import { z } from "zod";
import { normalizeConnectionInput } from "@/lib/storage/providers";

const GB = 1024 * 1024 * 1024;

/**
 * Storage connection form schema. Field rules differ per provider, so the work is done
 * by normalizeConnectionInput (shared with the browser); errors are reported per field.
 * The parsed value is normalized: canonical endpoint, derived region, trimmed keys.
 *
 * @param {{ requireSecret?: boolean }} [options] secret may be blank when editing a saved connection
 */
export function makeStorageConnectionSchema({ requireSecret = true } = {}) {
  // Fields a provider doesn't use (e.g. accessKeyId and region for Supabase) arrive as
  // null once the form has normalized them, so null is treated like an empty field.
  const text = () =>
    z
      .string()
      .nullish()
      .transform((v) => v ?? "");
  return z
    .object({
      provider: z.string({ error: "Choose a storage provider" }),
      name: text(),
      endpoint: text(),
      region: text(),
      bucketName: text(),
      accessKeyId: text(),
      secretAccessKey: text(),
    })
    .transform((input, ctx) => {
      const { value, errors } = normalizeConnectionInput(input, { requireSecret });
      for (const [path, message] of Object.entries(errors)) {
        ctx.addIssue({ code: "custom", path: [path], message });
      }
      return Object.keys(errors).length ? z.NEVER : value;
    });
}

export const storageConnectionSchema = makeStorageConnectionSchema();

const optionalDate = z
  .union([z.string(), z.null()])
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || !Number.isNaN(Date.parse(v)), "Invalid date");

export const eventCreateSchema = z.object({
  title: z.string().trim().min(2, "Give your event a name (2+ characters)").max(120, "Keep the title under 120 characters"),
  description: z.string().trim().max(1000, "Keep the description under 1000 characters").optional().default(""),
  expiresAt: optionalDate.refine(
    (v) => v === null || Date.parse(v) > Date.now(),
    "Expiration must be in the future"
  ),
  storageLimitGb: z.coerce.number().min(0.1, "Minimum is 0.1 GB").max(10000, "Maximum is 10,000 GB").default(10),
  storageConnectionId: z.uuid("Choose where uploads are stored").optional(),
});

export const eventUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    status: z.enum(["active", "paused", "archived"]).optional(),
    expiresAt: optionalDate,
    storageLimitGb: z.coerce.number().min(0.1).max(10000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const uploadInitSchema = z.object({
  slug: z.string().regex(/^[A-Za-z0-9]{10,32}$/, "Invalid event link"),
  uploaderName: z.string().trim().max(80, "Name is too long").optional().default(""),
  files: z
    .array(
      z.object({
        name: z.string().min(1).max(500),
        size: z.number().int().positive(),
        type: z.string().max(100).optional().default(""),
      })
    )
    .min(1, "Choose at least one file")
    .max(20, "Upload at most 20 files at a time"),
});

export const uploadCompleteSchema = z.object({
  fileId: z.uuid(),
  token: z.string().min(10).max(200),
});

export const fileIdsSchema = z.object({
  fileIds: z.array(z.uuid()).min(1, "Select at least one file").max(500, "Too many files selected"),
});

const futureDateOrNull = z
  .union([z.string(), z.null()])
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || !Number.isNaN(Date.parse(v)), "Invalid date")
  .refine((v) => v === null || Date.parse(v) > Date.now(), "Expiry must be in the future");

/** Create (or regenerate) a public gallery link. */
export const galleryShareCreateSchema = z.object({
  expiresAt: futureDateOrNull.optional(),
  allowDownloads: z.boolean().optional(),
  regenerate: z.boolean().optional(),
});

/** Change an existing public gallery link. `expiresAt: null` removes the expiry. */
export const galleryShareUpdateSchema = z
  .object({
    isEnabled: z.boolean().optional(),
    allowDownloads: z.boolean().optional(),
    expiresAt: futureDateOrNull.optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const coverInitSchema = z.object({
  name: z.string().min(1).max(500),
  size: z.number().int().positive(),
  type: z.string().max(100).optional().default(""),
});

export const coverConfirmSchema = z.object({
  key: z.string().min(10).max(300),
});

export const authSchemas = {
  login: z.object({
    email: z.email("Enter a valid email"),
    password: z.string().min(1, "Enter your password"),
  }),
  signup: z.object({
    fullName: z.string().trim().min(2, "Enter your name").max(120),
    email: z.email("Enter a valid email"),
    password: z.string().min(8, "Use at least 8 characters").max(72),
  }),
  forgot: z.object({ email: z.email("Enter a valid email") }),
  reset: z
    .object({
      password: z.string().min(8, "Use at least 8 characters").max(72),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] }),
};

export function gbToBytes(gb) {
  return Math.round(Number(gb) * GB);
}

export function bytesToGb(bytes) {
  return Math.round((Number(bytes) / GB) * 10) / 10;
}

/** First readable validation message from a ZodError. */
export function zodMessage(error) {
  return error?.issues?.[0]?.message || "Invalid request";
}
