import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError } from "@/lib/utils/api";
import { getAppUrl } from "@/lib/env";
import { generateSlug } from "@/lib/security/ids";
import { hashIdentifier } from "@/lib/security/encryption";
import { getClientIpHash } from "@/lib/security/request";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";
import { getStorageForConnection } from "@/lib/storage/connections";
import {
  GALLERY_ERROR_MESSAGES,
  GALLERY_TOKEN_PATTERN,
  getGalleryLinkState,
  publicGalleryUrl,
} from "@/lib/utils/gallery";

const LINK_COLUMNS = "id, event_id, token, is_enabled, allow_downloads, expires_at, revoked_at, created_at, updated_at";

/** Random, unguessable public token: 32 chars from a 57-symbol alphabet (~187 bits). */
export function generateGalleryToken() {
  return generateSlug(32);
}

/** Browser-safe view of a link for its OWNER (includes the token, which the owner needs to share it). */
export function shapeOwnerLink(row) {
  if (!row) return null;
  return {
    id: row.id,
    token: row.token,
    url: publicGalleryUrl(getAppUrl(), row.token),
    isEnabled: row.is_enabled,
    allowDownloads: row.allow_downloads,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    state: getGalleryLinkState(row),
  };
}

/** The event's current link: the live one, or else the most recently revoked one (null if never shared). */
export async function getGalleryLinkForEvent(eventId) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("gallery_links")
    .select(LINK_COLUMNS)
    .eq("event_id", eventId)
    .order("revoked_at", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Could not load the gallery link");
  return data;
}

/**
 * Look a public token up and decide, right now, whether it grants access.
 * Called on EVERY public request: revoking, pausing or letting a link expire takes effect
 * immediately, because nothing about the decision is cached or embedded in a signed value.
 *
 * @returns {Promise<{ state: string, link?: object, event?: object }>}
 */
export async function resolveGalleryLink(token) {
  if (!GALLERY_TOKEN_PATTERN.test(String(token || ""))) return { state: "missing" };
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("gallery_links")
    .select(
      `${LINK_COLUMNS}, events!inner(id, user_id, storage_connection_id, title, description, cover_image_key, created_at)`
    )
    .eq("token", token)
    .maybeSingle();
  if (error) throw new Error("Could not load the gallery");
  if (!data) return { state: "missing" };

  const { events: event, ...link } = data;
  return { state: getGalleryLinkState(link), link, event };
}

const STATUS_BY_STATE = { missing: 404, revoked: 404, paused: 403, expired: 410 };

export function galleryStateError(state) {
  return apiError(GALLERY_ERROR_MESSAGES[state] || GALLERY_ERROR_MESSAGES.missing, STATUS_BY_STATE[state] || 404, `GALLERY_${state.toUpperCase()}`);
}

const RATE_LIMIT_SETS = {
  view: (ip, link) => [
    [`gallery-view:${ip}`, LIMITS.galleryViewPerIp],
    [`gallery-view-link:${link}`, LIMITS.galleryViewPerLink],
  ],
  download: (ip, link) => [
    [`gallery-dl:${ip}`, LIMITS.galleryDownloadPerIp],
    [`gallery-view-link:${link}`, LIMITS.galleryViewPerLink],
  ],
  zip: (ip, link) => [
    [`gallery-zip:${ip}`, LIMITS.galleryZipPerIp],
    [`gallery-zip-link:${link}`, LIMITS.galleryZipPerLink],
  ],
};

/**
 * Authorize one public gallery request end to end:
 *   1. rate limit (per visitor IP and per link; the token is hashed before it is stored),
 *   2. the link exists and is currently active (not revoked, paused or expired),
 *   3. for downloads, the owner allows them,
 *   4. load the storage provider of THIS event's own connection.
 *
 * Returns { response } to send immediately, or { link, event, storage }.
 *
 * @param {Request} request
 * @param {string} token
 * @param {{ kind: "view" | "download" | "zip" }} options
 */
export async function authorizeGalleryRequest(request, token, { kind }) {
  const tokenKey = hashIdentifier(String(token)).slice(0, 24);
  const limited = await enforceRateLimits(
    RATE_LIMIT_SETS[kind](getClientIpHash(request), tokenKey),
    GALLERY_ERROR_MESSAGES.rate_limited
  );
  if (limited) return { response: limited };

  let resolved;
  try {
    resolved = await resolveGalleryLink(token);
  } catch {
    return { response: apiError("The gallery is temporarily unavailable.", 503) };
  }
  if (resolved.state !== "active") return { response: galleryStateError(resolved.state) };

  if (kind !== "view" && !resolved.link.allow_downloads) {
    return { response: apiError(GALLERY_ERROR_MESSAGES.downloads_disabled, 403, "GALLERY_DOWNLOADS_DISABLED") };
  }

  let storage = null;
  try {
    storage = await getStorageForConnection({
      userId: resolved.event.user_id,
      connectionId: resolved.event.storage_connection_id,
    });
  } catch {
    storage = null;
  }
  if (!storage) return { response: apiError("This gallery's storage isn't available right now. Please try again later.", 503, "STORAGE_UNAVAILABLE") };

  return { link: resolved.link, event: resolved.event, storage };
}

/**
 * Everything the public gallery PAGE needs, behind the same checks as the API:
 * rate limit, live link, and a signed cover URL. Returns { state } for a closed link.
 * `requestHeaders` is the result of next/headers `headers()`.
 */
export async function getPublicGalleryPage(token, requestHeaders) {
  const tokenKey = hashIdentifier(String(token)).slice(0, 24);
  const limited = await enforceRateLimits(
    RATE_LIMIT_SETS.view(getClientIpHash({ headers: requestHeaders }), tokenKey),
    GALLERY_ERROR_MESSAGES.rate_limited
  );
  if (limited) return { state: "rate_limited" };

  const resolved = await resolveGalleryLink(token);
  if (resolved.state !== "active") return { state: resolved.state };
  const { link, event } = resolved;

  const admin = createAdminClient();
  const countOf = async (like) => {
    let q = admin.from("uploaded_files").select("id", { count: "exact", head: true }).eq("event_id", event.id).eq("upload_status", "completed");
    if (like) q = q.like("mime_type", like);
    const { count } = await q;
    return count ?? 0;
  };
  const [photos, videos] = await Promise.all([countOf("image/%"), countOf("video/%")]);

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
    state: "active",
    gallery: {
      title: event.title,
      description: event.description,
      coverUrl,
      photos,
      videos,
      allowDownloads: link.allow_downloads,
      expiresAt: link.expires_at,
    },
  };
}
