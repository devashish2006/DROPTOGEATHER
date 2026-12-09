import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, getOwnedEvent, json, readJson, requireUser } from "@/lib/utils/api";
import { fileIdsSchema, zodMessage } from "@/lib/validation/schemas";
import { getStorageForConnection, StorageCredentialsError } from "@/lib/storage/connections";
import { describeStorageError } from "@/lib/storage";

export const runtime = "nodejs";

const PAGE_SIZE = 60;

async function loadStorage(userId, event) {
  try {
    return { storage: await getStorageForConnection({ userId, connectionId: event.storage_connection_id }) };
  } catch (e) {
    if (e instanceof StorageCredentialsError) return { response: apiError(e.message, 409) };
    throw e;
  }
}

/** List completed uploads with short-lived preview URLs. Query: ?type=image|video&offset=0 */
export async function GET(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const event = await getOwnedEvent(id, auth.user.id, "id, storage_connection_id");
  if (!event) return apiError("Event not found", 404);

  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  const offset = Math.max(0, Number.parseInt(url.searchParams.get("offset") || "0", 10) || 0);

  const admin = createAdminClient();
  let query = admin
    .from("uploaded_files")
    .select("id, original_filename, object_key, mime_type, file_size_bytes, uploader_name, created_at, completed_at", {
      count: "exact",
    })
    .eq("event_id", id)
    .eq("upload_status", "completed")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1);
  if (type === "image") query = query.like("mime_type", "image/%");
  if (type === "video") query = query.like("mime_type", "video/%");

  const { data: rows, error, count } = await query;
  if (error) return apiError("Could not load files", 500);

  const { storage, response } = await loadStorage(auth.user.id, event);
  if (response) return response;

  const files = await Promise.all(
    rows.map(async (f) => {
      let previewUrl = null;
      if (storage) {
        try {
          // 1-hour inline URLs so the gallery stays usable; the UI refreshes them periodically.
          previewUrl = await storage.generateDownloadUrl(f.object_key, { contentType: f.mime_type, expiresIn: 3600 });
        } catch {
          previewUrl = null;
        }
      }
      return {
        id: f.id,
        name: f.original_filename,
        mimeType: f.mime_type,
        kind: f.mime_type.startsWith("video/") ? "video" : "image",
        size: Number(f.file_size_bytes),
        uploaderName: f.uploader_name,
        createdAt: f.completed_at || f.created_at,
        previewUrl,
      };
    })
  );

  const nextOffset = offset + rows.length < (count ?? 0) ? offset + rows.length : null;
  return json({ files, total: count ?? 0, nextOffset });
}

/**
 * Delete selected files: objects are removed from storage first; only records whose object
 * was deleted successfully are removed from the database.
 */
export async function DELETE(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const event = await getOwnedEvent(id, auth.user.id, "id, storage_connection_id");
  if (!event) return apiError("Event not found", 404);

  const parsed = fileIdsSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);

  const admin = createAdminClient();
  const { data: files, error } = await admin
    .from("uploaded_files")
    .select("id, object_key")
    .eq("event_id", id) // scoping: ids from other events are silently ignored
    .in("id", parsed.data.fileIds);
  if (error) return apiError("Could not load files", 500);
  if (!files.length) return apiError("No matching files", 404);

  const { storage, response } = await loadStorage(auth.user.id, event);
  if (response) return response;
  if (!storage) return apiError("Storage connection missing", 409);

  let failedKeys;
  try {
    failedKeys = new Set(await storage.deleteFiles(files.map((f) => f.object_key)));
  } catch (e) {
    return apiError(describeStorageError(e, storage.providerId).message, 502);
  }

  const deletedIds = files.filter((f) => !failedKeys.has(f.object_key)).map((f) => f.id);
  if (deletedIds.length) {
    const { error: dbError } = await admin.from("uploaded_files").delete().eq("event_id", id).in("id", deletedIds);
    if (dbError) return apiError("Files were removed from storage but records could not be updated", 500);
  }

  return json({ deleted: deletedIds.length, failed: failedKeys.size });
}
