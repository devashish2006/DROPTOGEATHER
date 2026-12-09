import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, json, readJson } from "@/lib/utils/api";
import { uploadInitSchema, zodMessage } from "@/lib/validation/schemas";
import { getStorageForConnection } from "@/lib/storage/connections";
import { generateObjectKey } from "@/lib/security/ids";
import { signUploadToken } from "@/lib/security/encryption";
import { getClientIpHash } from "@/lib/security/request";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";
import { getMaxFileBytes, resolveFileType, sanitizeFilename, formatBytes } from "@/lib/validation/files";
import { getEventState, UPLOAD_ERROR_MESSAGES } from "@/lib/utils/events";

export const runtime = "nodejs";

/**
 * Public (no login) upload authorization.
 * For each requested file: validate type & size, atomically reserve quota in the
 * database, then return a short-lived signed PUT URL for a random object key in the
 * event's selected storage provider. Files go from the browser straight to that bucket.
 */
export async function POST(request) {
  const parsed = uploadInitSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const { slug, uploaderName, files } = parsed.data;

  const ipHash = getClientIpHash(request);
  const limited = await enforceRateLimits(
    [
      [`upload-init:${ipHash}:${slug}`, LIMITS.uploadInitPerIp],
      [`upload-init-event:${slug}`, LIMITS.uploadInitPerEvent],
    ],
    UPLOAD_ERROR_MESSAGES.RATE_LIMITED
  );
  if (limited) return limited;

  const admin = createAdminClient();
  const { data: event } = await admin
    .from("events")
    .select("id, user_id, storage_connection_id, status, expires_at")
    .eq("slug", slug)
    .maybeSingle();

  const state = getEventState(event);
  if (state !== "active") {
    const code = `EVENT_${state === "missing" ? "NOT_FOUND" : state.toUpperCase()}`;
    return apiError(UPLOAD_ERROR_MESSAGES[code], state === "missing" ? 404 : 403, code);
  }

  // Credentials are loaded for the event's own connection, scoped to the event's organizer.
  let storage;
  try {
    storage = await getStorageForConnection({ userId: event.user_id, connectionId: event.storage_connection_id });
  } catch {
    storage = null;
  }
  if (!storage) return apiError(UPLOAD_ERROR_MESSAGES.STORAGE_UNAVAILABLE, 503, "STORAGE_UNAVAILABLE");

  await cleanupStalePending(admin, storage, event.id);

  const maxFileBytes = getMaxFileBytes();
  const cleanName = sanitizeFilename(uploaderName).slice(0, 80);
  const results = [];

  for (const [index, file] of files.entries()) {
    const type = resolveFileType(file.name, file.type);
    if (!type) {
      results.push({ index, ok: false, code: "UNSUPPORTED_TYPE", error: UPLOAD_ERROR_MESSAGES.UNSUPPORTED_TYPE });
      continue;
    }
    if (file.size > maxFileBytes) {
      results.push({
        index,
        ok: false,
        code: "FILE_TOO_LARGE",
        error: `Files must be ${formatBytes(maxFileBytes)} or smaller.`,
      });
      continue;
    }

    const objectKey = generateObjectKey(event.id, type.ext === "jpeg" ? "jpg" : type.ext);
    const { data: reservation, error } = await admin.rpc("reserve_upload", {
      p_event_id: event.id,
      p_object_key: objectKey,
      p_original_filename: sanitizeFilename(file.name),
      p_mime_type: type.mime,
      p_size: file.size,
      p_uploader_name: uploaderName ? cleanName : "",
      p_ip_hash: ipHash,
      p_max_file_bytes: maxFileBytes,
    });
    const row = reservation?.[0];
    if (error || !row) {
      results.push({ index, ok: false, code: "SERVER_ERROR", error: "Could not authorize this upload. Please retry." });
      continue;
    }
    if (row.error_code) {
      results.push({ index, ok: false, code: row.error_code, error: UPLOAD_ERROR_MESSAGES[row.error_code] || "Upload not allowed" });
      // Event-level failures apply to every remaining file.
      if (row.error_code.startsWith("EVENT_")) break;
      continue;
    }

    let upload;
    try {
      upload = await storage.generateUploadUrl(objectKey, { contentType: type.mime });
    } catch {
      await admin.from("uploaded_files").update({ upload_status: "failed" }).eq("id", row.file_id);
      results.push({ index, ok: false, code: "STORAGE_UNAVAILABLE", error: UPLOAD_ERROR_MESSAGES.STORAGE_UNAVAILABLE });
      continue;
    }
    results.push({
      index,
      ok: true,
      fileId: row.file_id,
      token: signUploadToken(row.file_id),
      upload: { url: upload.url, method: "PUT", headers: upload.headers },
    });
  }

  return json({ results, maxFileBytes });
}

/**
 * Pending reservations older than 2 hours are abandoned uploads: delete any object
 * that may have landed and mark them failed so they stop counting toward the quota.
 */
async function cleanupStalePending(admin, storage, eventId) {
  try {
    const cutoff = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const { data: stale } = await admin
      .from("uploaded_files")
      .select("id, object_key")
      .eq("event_id", eventId)
      .eq("upload_status", "pending")
      .lt("created_at", cutoff)
      .limit(50);
    if (!stale?.length) return;
    await storage.deleteFiles(stale.map((s) => s.object_key));
    await admin
      .from("uploaded_files")
      .update({ upload_status: "failed" })
      .in(
        "id",
        stale.map((s) => s.id)
      );
  } catch {
    // Best effort only.
  }
}
