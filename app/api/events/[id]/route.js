import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, getOwnedEvent, json, readJson, requireUser } from "@/lib/utils/api";
import { eventUpdateSchema, gbToBytes, zodMessage } from "@/lib/validation/schemas";
import { getEventForUser } from "@/lib/events/server";
import { getStorageForConnection } from "@/lib/storage/connections";
import { describeStorageError } from "@/lib/storage";
import { eventPrefix } from "@/lib/security/ids";
import { logActivity } from "@/lib/activity/server";

export const runtime = "nodejs";

export async function GET(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  const event = await getEventForUser(id, auth.user.id);
  if (!event) return apiError("Event not found", 404);
  return json({ event });
}

export async function PATCH(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;

  const event = await getOwnedEvent(id, auth.user.id, "id");
  if (!event) return apiError("Event not found", 404);

  const parsed = eventUpdateSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const input = parsed.data;

  const patch = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description || null;
  if (input.status !== undefined) patch.status = input.status;
  if (input.expiresAt !== undefined) patch.expires_at = input.expiresAt ? new Date(input.expiresAt).toISOString() : null;
  if (input.storageLimitGb !== undefined) patch.max_storage_bytes = gbToBytes(input.storageLimitGb);
  if (!Object.keys(patch).length) return apiError("Nothing to update", 422);

  const admin = createAdminClient();
  const { error } = await admin.from("events").update(patch).eq("id", id).eq("user_id", auth.user.id);
  if (error) return apiError("Could not update the event", 500);

  return json({ event: await getEventForUser(id, auth.user.id) });
}

/**
 * Delete an event: first every object under its storage prefix, then the database rows.
 * If storage cleanup fails, nothing is deleted unless `?force=true` is passed
 * (for buckets that no longer exist); files may then remain in the bucket.
 */
export async function DELETE(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  const force = new URL(request.url).searchParams.get("force") === "true";

  const event = await getOwnedEvent(id, auth.user.id, "id, storage_connection_id, title");
  if (!event) return apiError("Event not found", 404);

  let storageError = null;
  let storage = null;
  try {
    storage = await getStorageForConnection({ userId: auth.user.id, connectionId: event.storage_connection_id });
    if (!storage) throw new Error("Storage connection missing");
    const failed = await storage.deletePrefix(eventPrefix(id));
    if (failed.length) storageError = `${failed.length} file(s) could not be removed from your bucket.`;
  } catch (e) {
    storageError = storage ? describeStorageError(e, storage.providerId).message : e.message || "Storage cleanup failed";
  }

  if (storageError && !force) {
    return apiError(`${storageError} The event was not deleted.`, 502, "STORAGE_CLEANUP_FAILED");
  }

  const admin = createAdminClient();
  const { error } = await admin.from("events").delete().eq("id", id).eq("user_id", auth.user.id);
  if (error) return apiError("Could not delete the event", 500);
  logActivity(request.headers, { userId: auth.user.id, action: "event_deleted", details: { eventId: id, title: event.title } });
  return json({ ok: true, storageWarning: storageError });
}
