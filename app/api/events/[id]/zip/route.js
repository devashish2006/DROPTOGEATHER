import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, getOwnedEvent, requireUser } from "@/lib/utils/api";
import { getStorageForConnection, StorageCredentialsError } from "@/lib/storage/connections";
import { parseZipForm, streamZipResponse, ZIP_MAX_FILES } from "@/lib/events/zip";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Stream a ZIP of selected files (or all files) straight from storage to the browser.
 * Files are fetched one at a time and piped through the archive, so memory use
 * stays flat regardless of total size. Media is stored without recompression.
 *
 * Accepts a regular form POST (so the browser handles the download natively):
 *   fileIds = "uuid,uuid,..."  or  all = "1"
 */
export async function POST(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const event = await getOwnedEvent(id, auth.user.id, "id, title, storage_connection_id");
  if (!event) return apiError("Event not found", 404);

  const limited = await enforceRateLimits(
    [[`zip:${auth.user.id}`, LIMITS.zipPerUser]],
    "Too many downloads in a short time. Please wait a few minutes."
  );
  if (limited) return limited;

  const form = await parseZipForm(request);
  if (!form) return apiError("Invalid request", 400);
  const { all, ids } = form;
  if (!all && !ids.length) return apiError("Select at least one file", 422);

  const admin = createAdminClient();
  let query = admin
    .from("uploaded_files")
    .select("id, object_key, original_filename, uploader_name")
    .eq("event_id", id)
    .eq("upload_status", "completed")
    .order("created_at", { ascending: true })
    .limit(ZIP_MAX_FILES);
  if (!all) query = query.in("id", ids.slice(0, ZIP_MAX_FILES));
  const { data: files, error } = await query;
  if (error) return apiError("Could not load files", 500);
  if (!files.length) return apiError("No files to download", 404);

  let storage;
  try {
    storage = await getStorageForConnection({ userId: auth.user.id, connectionId: event.storage_connection_id });
  } catch (e) {
    if (e instanceof StorageCredentialsError) return apiError(e.message, 409);
    throw e;
  }
  if (!storage) return apiError("Storage connection missing", 409);

  return streamZipResponse({ request, storage, files, baseName: event.title });
}
