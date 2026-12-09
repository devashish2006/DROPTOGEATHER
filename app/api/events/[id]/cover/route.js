import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, getOwnedEvent, json, readJson, requireUser } from "@/lib/utils/api";
import { coverConfirmSchema, coverInitSchema, zodMessage } from "@/lib/validation/schemas";
import { getStorageForConnection, StorageCredentialsError } from "@/lib/storage/connections";
import { verifyUploadedObject } from "@/lib/storage/verify";
import { generateObjectKey } from "@/lib/security/ids";
import { COVER_EXTENSIONS, COVER_MAX_BYTES, resolveFileType } from "@/lib/validation/files";

export const runtime = "nodejs";

const COVER_MIMES = ["image/jpeg", "image/png", "image/webp"];

async function loadContext(request, params) {
  const auth = await requireUser(request);
  if (auth.response) return { response: auth.response };
  const { id } = await params;
  const event = await getOwnedEvent(id, auth.user.id, "id, storage_connection_id, cover_image_key");
  if (!event) return { response: apiError("Event not found", 404) };
  try {
    const storage = await getStorageForConnection({ userId: auth.user.id, connectionId: event.storage_connection_id });
    if (!storage) return { response: apiError("Storage connection missing", 409) };
    return { user: auth.user, event, storage };
  } catch (e) {
    if (e instanceof StorageCredentialsError) return { response: apiError(e.message, 409) };
    throw e;
  }
}

/** Step 1: authorize a cover image upload (signed PUT URL). */
export async function POST(request, { params }) {
  const ctx = await loadContext(request, params);
  if (ctx.response) return ctx.response;

  const parsed = coverInitSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const { name, size, type } = parsed.data;

  const fileType = resolveFileType(name, type);
  if (!fileType || !COVER_EXTENSIONS.includes(fileType.ext)) {
    return apiError("Cover images must be JPG, PNG or WEBP.", 422);
  }
  if (size > COVER_MAX_BYTES) return apiError("Cover images must be 10 MB or smaller.", 422);

  const key = generateObjectKey(ctx.event.id, fileType.ext === "jpeg" ? "jpg" : fileType.ext, "cover");
  let upload;
  try {
    upload = await ctx.storage.generateUploadUrl(key, { contentType: fileType.mime, expiresIn: 600 });
  } catch {
    return apiError("Could not reach your storage provider. Test the connection in Storage settings.", 502);
  }
  return json({ key, upload });
}

/** Step 2: confirm the cover after the browser uploaded it; verify bytes, then swap it in. */
export async function PUT(request, { params }) {
  const ctx = await loadContext(request, params);
  if (ctx.response) return ctx.response;

  const parsed = coverConfirmSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const { key } = parsed.data;

  // Only keys inside this event's cover folder may be referenced.
  if (!key.startsWith(`events/${ctx.event.id}/cover/`) || key.includes("..")) {
    return apiError("Invalid cover reference", 422);
  }

  let result;
  try {
    result = await verifyUploadedObject(ctx.storage, key, { maxBytes: COVER_MAX_BYTES, allowedMimes: COVER_MIMES });
  } catch {
    return apiError("Could not verify the cover with storage. Please retry.", 502);
  }
  if (!result.ok) {
    await ctx.storage.deleteFile(key).catch(() => {});
    return apiError("The uploaded cover is not a valid JPG, PNG or WEBP image.", 422);
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("events")
    .update({ cover_image_key: key })
    .eq("id", ctx.event.id)
    .eq("user_id", ctx.user.id);
  if (error) return apiError("Could not save the cover", 500);

  if (ctx.event.cover_image_key && ctx.event.cover_image_key !== key) {
    await ctx.storage.deleteFile(ctx.event.cover_image_key).catch(() => {});
  }

  const coverUrl = await ctx.storage.generateDownloadUrl(key, { expiresIn: 3600 }).catch(() => null);
  return json({ coverUrl });
}

/** Remove the cover image from the event and the bucket. */
export async function DELETE(request, { params }) {
  const ctx = await loadContext(request, params);
  if (ctx.response) return ctx.response;
  if (!ctx.event.cover_image_key) return json({ ok: true });

  await ctx.storage.deleteFile(ctx.event.cover_image_key).catch(() => {});
  const admin = createAdminClient();
  await admin.from("events").update({ cover_image_key: null }).eq("id", ctx.event.id).eq("user_id", ctx.user.id);
  return json({ ok: true });
}
