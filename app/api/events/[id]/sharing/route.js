import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, getOwnedEvent, json, readJson, requireUser } from "@/lib/utils/api";
import { galleryShareCreateSchema, galleryShareUpdateSchema, zodMessage } from "@/lib/validation/schemas";
import { generateGalleryToken, getGalleryLinkForEvent, shapeOwnerLink } from "@/lib/gallery/server";
import { logActivity } from "@/lib/activity/server";

export const runtime = "nodejs";

const LINK_COLUMNS = "id, event_id, token, is_enabled, allow_downloads, expires_at, revoked_at, created_at, updated_at";

/** Every handler first proves the caller owns the event (ownership is part of the query). */
async function authorize(request, params) {
  const auth = await requireUser(request);
  if (auth.response) return { response: auth.response };
  const { id } = await params;
  const event = await getOwnedEvent(id, auth.user.id, "id");
  if (!event) return { response: apiError("Event not found", 404) };
  return { eventId: event.id, userId: auth.user.id };
}

/** The event's public gallery link (live, or the last revoked one), or null if never shared. */
export async function GET(request, { params }) {
  const ctx = await authorize(request, params);
  if (ctx.response) return ctx.response;
  try {
    return json({ link: shapeOwnerLink(await getGalleryLinkForEvent(ctx.eventId)) });
  } catch {
    return apiError("Could not load the gallery link", 500);
  }
}

/**
 * Create a public gallery link, or replace the live one with `{ regenerate: true }`
 * (the old token is revoked first, so it stops working immediately).
 */
export async function POST(request, { params }) {
  const ctx = await authorize(request, params);
  if (ctx.response) return ctx.response;

  const parsed = galleryShareCreateSchema.safeParse((await readJson(request)) || {});
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const input = parsed.data;

  const admin = createAdminClient();
  const { data: live, error: liveError } = await admin
    .from("gallery_links")
    .select("id")
    .eq("event_id", ctx.eventId)
    .is("revoked_at", null)
    .maybeSingle();
  if (liveError) return apiError("Could not create the gallery link", 500);

  if (live && !input.regenerate) {
    return apiError("This event already has a gallery link. Revoke it first, or regenerate it.", 409, "ALREADY_SHARED");
  }
  if (live) {
    const { error } = await admin
      .from("gallery_links")
      .update({ revoked_at: new Date().toISOString(), is_enabled: false })
      .eq("id", live.id)
      .eq("event_id", ctx.eventId);
    if (error) return apiError("Could not replace the old link", 500);
  }

  // Retry on the (astronomically unlikely) token collision; a concurrent create hits the
  // one-live-link-per-event index (23505) and is reported as already shared.
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await admin
      .from("gallery_links")
      .insert({
        event_id: ctx.eventId,
        token: generateGalleryToken(),
        is_enabled: true,
        allow_downloads: input.allowDownloads ?? true,
        expires_at: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
      })
      .select(LINK_COLUMNS)
      .single();
    if (!error) {
      logActivity(request.headers, { userId: ctx.userId, action: "gallery_shared", details: { eventId: ctx.eventId } });
      return json({ link: shapeOwnerLink(data) }, { status: 201 });
    }
    if (error.code === "23505" && /event_id|one_live/i.test(`${error.message} ${error.details}`)) {
      return apiError("This event already has a gallery link.", 409, "ALREADY_SHARED");
    }
    if (error.code !== "23505") break;
  }
  return apiError("Could not create the gallery link. Please try again.", 500);
}

/** Enable/disable (pause/reactivate), change the expiry, or change download permission. */
export async function PATCH(request, { params }) {
  const ctx = await authorize(request, params);
  if (ctx.response) return ctx.response;

  const parsed = galleryShareUpdateSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const input = parsed.data;

  const patch = {};
  if (input.isEnabled !== undefined) patch.is_enabled = input.isEnabled;
  if (input.allowDownloads !== undefined) patch.allow_downloads = input.allowDownloads;
  if (input.expiresAt !== undefined) patch.expires_at = input.expiresAt ? new Date(input.expiresAt).toISOString() : null;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("gallery_links")
    .update(patch)
    .eq("event_id", ctx.eventId)
    .is("revoked_at", null) // a revoked link can never be changed or revived
    .select(LINK_COLUMNS)
    .maybeSingle();
  if (error) return apiError("Could not update the gallery link", 500);
  if (!data) return apiError("There is no active gallery link to change. Generate a new one.", 404, "NO_LINK");
  return json({ link: shapeOwnerLink(data) });
}

/** Revoke the live link for good. Visitors lose access on their next request. */
export async function DELETE(request, { params }) {
  const ctx = await authorize(request, params);
  if (ctx.response) return ctx.response;

  const admin = createAdminClient();
  const { error } = await admin
    .from("gallery_links")
    .update({ revoked_at: new Date().toISOString(), is_enabled: false })
    .eq("event_id", ctx.eventId)
    .is("revoked_at", null);
  if (error) return apiError("Could not revoke the gallery link", 500);
  return json({ link: shapeOwnerLink(await getGalleryLinkForEvent(ctx.eventId)) });
}
