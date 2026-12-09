import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStorageForConnection } from "@/lib/storage/connections";
import { providerLabel } from "@/lib/storage/providers";
import { getEventState, publicUploadUrl } from "@/lib/utils/events";
import { getAppUrl } from "@/lib/env";

const EVENT_COLUMNS =
  "id, user_id, storage_connection_id, title, description, slug, cover_image_key, status, max_storage_bytes, expires_at, created_at, updated_at";

/** Owner views also include which storage connection the event uses. */
const OWNER_EVENT_COLUMNS = `${EVENT_COLUMNS}, storage_connections!events_storage_connection_owner_fkey(id, name, provider, bucket_name, connection_status)`;

/** Sign cover image URLs for a list of events (one credential load per storage connection). */
async function attachCoverUrls(userId, events) {
  const connectionIds = [...new Set(events.filter((e) => e.cover_image_key).map((e) => e.storage_connection_id))];
  if (!connectionIds.length) return events.map((e) => ({ ...e, coverUrl: null }));

  const storages = new Map(
    await Promise.all(
      connectionIds.map(async (connectionId) => {
        try {
          return [connectionId, await getStorageForConnection({ userId, connectionId })];
        } catch {
          return [connectionId, null];
        }
      })
    )
  );
  return Promise.all(
    events.map(async (e) => {
      const storage = e.cover_image_key ? storages.get(e.storage_connection_id) : null;
      if (!storage) return { ...e, coverUrl: null };
      try {
        return { ...e, coverUrl: await storage.generateDownloadUrl(e.cover_image_key, { expiresIn: 3600 }) };
      } catch {
        return { ...e, coverUrl: null };
      }
    })
  );
}

/** Browser-safe summary of the event's storage connection (never credentials). */
function shapeStorage(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    providerLabel: providerLabel(row.provider),
    bucketName: row.bucket_name,
    status: row.connection_status,
  };
}

function shapeEvent(raw, stats) {
  const { storage_connections: connection, ...event } = raw;
  return {
    ...event,
    storage: shapeStorage(connection),
    uploadUrl: publicUploadUrl(getAppUrl(), event.slug),
    state: getEventState(event),
    fileCount: Number(stats?.file_count ?? 0),
    totalBytes: Number(stats?.total_bytes ?? 0),
    imageCount: Number(stats?.image_count ?? 0),
    videoCount: Number(stats?.video_count ?? 0),
    lastUploadAt: stats?.last_upload_at ?? null,
  };
}

/** All events for an organizer, newest first, with upload stats and signed cover URLs. */
export async function listEventsForUser(userId, { limit } = {}) {
  const admin = createAdminClient();
  let query = admin.from("events").select(OWNER_EVENT_COLUMNS).eq("user_id", userId).order("created_at", { ascending: false });
  if (limit) query = query.limit(limit);
  const { data: events, error } = await query;
  if (error) throw new Error("Could not load events");

  const ids = events.map((e) => e.id);
  let statsById = {};
  if (ids.length) {
    const { data: stats } = await admin.from("event_file_stats").select("*").in("event_id", ids);
    statsById = Object.fromEntries((stats || []).map((s) => [s.event_id, s]));
  }
  const shaped = events.map((e) => shapeEvent(e, statsById[e.id]));
  return attachCoverUrls(userId, shaped);
}

/** Totals for the dashboard. */
export async function getDashboardTotals(userId) {
  const admin = createAdminClient();
  const { data, error } = await admin.from("event_file_stats").select("file_count, total_bytes").eq("user_id", userId);
  if (error) throw new Error("Could not load stats");
  return {
    totalEvents: data.length,
    totalFiles: data.reduce((sum, s) => sum + Number(s.file_count), 0),
    totalBytes: data.reduce((sum, s) => sum + Number(s.total_bytes), 0),
  };
}

/** One event owned by the user, with stats and a signed cover URL. Null if not owned/missing. */
export async function getEventForUser(eventId, userId) {
  if (!/^[0-9a-f-]{36}$/i.test(String(eventId))) return null;
  const admin = createAdminClient();
  const { data: event } = await admin.from("events").select(OWNER_EVENT_COLUMNS).eq("id", eventId).eq("user_id", userId).maybeSingle();
  if (!event) return null;
  const { data: stats } = await admin.from("event_file_stats").select("*").eq("event_id", eventId).maybeSingle();
  const [withCover] = await attachCoverUrls(userId, [shapeEvent(event, stats)]);
  return withCover;
}

/**
 * Public-safe view of an event for the anonymous upload page.
 * Exposes only what uploaders need: no owner id, keys, or quota internals.
 */
export async function getPublicEventBySlug(slug) {
  if (!/^[A-Za-z0-9]{10,32}$/.test(String(slug))) return null;
  const admin = createAdminClient();
  const { data: event } = await admin.from("events").select(EVENT_COLUMNS).eq("slug", slug).maybeSingle();
  if (!event) return null;

  const { data: owner } = await admin.from("profiles").select("full_name").eq("id", event.user_id).maybeSingle();
  const { data: usage } = await admin.rpc("event_storage_usage", { p_event_id: event.id });
  const used = Number(usage?.[0]?.completed_bytes ?? 0);

  let coverUrl = null;
  if (event.cover_image_key) {
    try {
      const storage = await getStorageForConnection({ userId: event.user_id, connectionId: event.storage_connection_id });
      if (storage) coverUrl = await storage.generateDownloadUrl(event.cover_image_key, { expiresIn: 3600 });
    } catch {
      coverUrl = null;
    }
  }

  return {
    slug: event.slug,
    title: event.title,
    description: event.description,
    organizerName: owner?.full_name || null,
    state: getEventState(event),
    expiresAt: event.expires_at,
    coverUrl,
    storageFull: used >= Number(event.max_storage_bytes),
  };
}
