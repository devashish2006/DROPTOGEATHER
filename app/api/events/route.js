import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, json, readJson, requireUser } from "@/lib/utils/api";
import { eventCreateSchema, gbToBytes, zodMessage } from "@/lib/validation/schemas";
import { generateSlug } from "@/lib/security/ids";
import { listEventsForUser } from "@/lib/events/server";
import { getAppUrl } from "@/lib/env";
import { publicUploadUrl } from "@/lib/utils/events";
import { logActivity } from "@/lib/activity/server";

export const runtime = "nodejs";

export async function GET(request) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    const events = await listEventsForUser(auth.user.id);
    return json({ events });
  } catch {
    return apiError("Could not load events", 500);
  }
}

export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const userId = auth.user.id;

  const parsed = eventCreateSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const input = parsed.data;

  // The event is tied to one of the organizer's own connections. Ownership is enforced
  // in the query (and again by the events -> storage_connections (id, user_id) foreign key).
  const admin = createAdminClient();
  const { data: connections, error: connError } = await admin
    .from("storage_connections")
    .select("id, connection_status")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (connError) return apiError("Could not load storage connections", 500);
  if (!connections.length) {
    return apiError("Connect a storage provider before creating an event.", 409, "NO_STORAGE");
  }

  let connection;
  if (input.storageConnectionId) {
    connection = connections.find((c) => c.id === input.storageConnectionId);
    if (!connection) return apiError("Storage connection not found", 404, "NO_STORAGE");
  } else {
    // Older clients don't send a choice: fall back to the only working connection.
    const working = connections.filter((c) => c.connection_status === "connected");
    if (working.length !== 1) return apiError("Choose where this event's uploads are stored.", 422, "CHOOSE_STORAGE");
    connection = working[0];
  }
  if (connection.connection_status !== "connected") {
    return apiError("This storage connection isn't working. Test it in Storage settings first.", 409, "STORAGE_UNVERIFIED");
  }

  // Retry on the (astronomically unlikely) chance of a slug collision.
  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = generateSlug();
    const { data, error } = await admin
      .from("events")
      .insert({
        user_id: userId,
        storage_connection_id: connection.id,
        title: input.title,
        description: input.description || null,
        slug,
        status: "active",
        max_storage_bytes: gbToBytes(input.storageLimitGb),
        expires_at: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
      })
      .select("id, slug, title")
      .single();

    if (!error) {
      logActivity(request.headers, { userId, action: "event_created", details: { eventId: data.id, title: data.title } });
      return json({ event: data, uploadUrl: publicUploadUrl(getAppUrl(), data.slug) }, { status: 201 });
    }
    if (error.code !== "23505") return apiError("Could not create the event", 500);
  }
  return apiError("Could not create the event. Please try again.", 500);
}
