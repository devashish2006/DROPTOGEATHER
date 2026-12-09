import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, json, readJson } from "@/lib/utils/api";
import { uploadCompleteSchema, zodMessage } from "@/lib/validation/schemas";
import { getStorageForConnection } from "@/lib/storage/connections";
import { verifyUploadedObject } from "@/lib/storage/verify";
import { verifyUploadToken } from "@/lib/security/encryption";
import { getClientIpHash } from "@/lib/security/request";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";
import { ALLOWED_MIME_TYPES, getMaxFileBytes } from "@/lib/validation/files";
import { UPLOAD_ERROR_MESSAGES } from "@/lib/utils/events";

export const runtime = "nodejs";

const FAILURE_MESSAGES = {
  NOT_FOUND: "The file didn't reach storage. Please try uploading it again.",
  EMPTY: "The uploaded file is empty.",
  SIZE_MISMATCH: "The uploaded file doesn't match what was authorized. Please try again.",
  FILE_TOO_LARGE: UPLOAD_ERROR_MESSAGES.FILE_TOO_LARGE,
  UNSUPPORTED_TYPE: "This file isn't a supported photo or video (JPG, PNG, WEBP, HEIC, MP4, MOV).",
};

/**
 * Called by the browser after its direct PUT to the organizer's storage finishes.
 * The notification is NOT trusted: the server checks the object exists in the bucket, its real
 * size matches the reservation, and its bytes are a supported media type. Invalid
 * objects are deleted from the bucket.
 */
export async function POST(request) {
  const parsed = uploadCompleteSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const { fileId, token } = parsed.data;

  if (!verifyUploadToken(fileId, token)) return apiError("Invalid upload reference", 403);

  const ipHash = getClientIpHash(request);
  const limited = await enforceRateLimits(
    [[`upload-complete:${ipHash}`, LIMITS.uploadCompletePerIp]],
    UPLOAD_ERROR_MESSAGES.RATE_LIMITED
  );
  if (limited) return limited;

  const admin = createAdminClient();
  const { data: file } = await admin
    .from("uploaded_files")
    .select("id, event_id, object_key, file_size_bytes, upload_status, events!inner(user_id, storage_connection_id)")
    .eq("id", fileId)
    .maybeSingle();
  if (!file) return apiError("Upload not found", 404);
  if (file.upload_status === "completed") return json({ ok: true, fileId });
  if (file.upload_status !== "pending") return apiError("This upload expired. Please upload the file again.", 410);

  let storage;
  try {
    storage = await getStorageForConnection({ userId: file.events.user_id, connectionId: file.events.storage_connection_id });
  } catch {
    storage = null;
  }
  if (!storage) return apiError(UPLOAD_ERROR_MESSAGES.STORAGE_UNAVAILABLE, 503, "STORAGE_UNAVAILABLE");

  let result;
  try {
    result = await verifyUploadedObject(storage, file.object_key, {
      expectedSize: file.file_size_bytes,
      maxBytes: getMaxFileBytes(),
      allowedMimes: ALLOWED_MIME_TYPES,
    });
  } catch {
    return apiError("Could not verify the upload with storage. Please retry.", 502);
  }

  if (!result.ok) {
    if (result.reason !== "NOT_FOUND") await storage.deleteFile(file.object_key).catch(() => {});
    // A missing object can be retried with the same reservation; anything else is final.
    if (result.reason !== "NOT_FOUND") {
      await admin.from("uploaded_files").update({ upload_status: "failed" }).eq("id", file.id);
    }
    return apiError(FAILURE_MESSAGES[result.reason] || "Upload verification failed", 422, result.reason);
  }

  const { error } = await admin
    .from("uploaded_files")
    .update({
      upload_status: "completed",
      mime_type: result.mime,
      file_size_bytes: result.size,
      completed_at: new Date().toISOString(),
    })
    .eq("id", file.id)
    .eq("upload_status", "pending");
  if (error) return apiError("Could not save the upload", 500);

  return json({ ok: true, fileId });
}
