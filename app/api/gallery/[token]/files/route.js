import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, json } from "@/lib/utils/api";
import { authorizeGalleryRequest } from "@/lib/gallery/server";

export const runtime = "nodejs";

const PAGE_SIZE = 60;
/** Signed preview URLs are short-lived; the gallery page quietly refreshes them. */
const PREVIEW_URL_TTL_SECONDS = 20 * 60;

/**
 * Public (no login) listing of ONE event's completed files, newest first.
 * Query: ?type=image|video&offset=0
 *
 * The response never contains storage keys, uploader names or IP hashes: only a display
 * name, type, size, date and a short-lived signed URL to the original object.
 */
export async function GET(request, { params }) {
  const { token } = await params;
  const ctx = await authorizeGalleryRequest(request, token, { kind: "view" });
  if (ctx.response) return ctx.response;

  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  const offset = Math.max(0, Number.parseInt(url.searchParams.get("offset") || "0", 10) || 0);

  const admin = createAdminClient();
  let query = admin
    .from("uploaded_files")
    .select("id, original_filename, object_key, mime_type, file_size_bytes, created_at, completed_at", { count: "exact" })
    .eq("event_id", ctx.event.id) // the link's own event; nothing else is reachable
    .eq("upload_status", "completed")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(offset, offset + PAGE_SIZE - 1);
  if (type === "image") query = query.like("mime_type", "image/%");
  if (type === "video") query = query.like("mime_type", "video/%");

  const { data: rows, error, count } = await query;
  if (error) return apiError("Could not load the gallery", 500);

  const files = await Promise.all(
    rows.map(async (f) => {
      let previewUrl = null;
      try {
        previewUrl = await ctx.storage.generateDownloadUrl(f.object_key, {
          contentType: f.mime_type,
          expiresIn: PREVIEW_URL_TTL_SECONDS,
        });
      } catch {
        previewUrl = null;
      }
      return {
        id: f.id,
        name: f.original_filename,
        mimeType: f.mime_type,
        kind: f.mime_type.startsWith("video/") ? "video" : "image",
        size: Number(f.file_size_bytes),
        createdAt: f.completed_at || f.created_at,
        previewUrl,
      };
    })
  );

  const nextOffset = offset + rows.length < (count ?? 0) ? offset + rows.length : null;
  return json({ files, total: count ?? 0, nextOffset, allowDownloads: ctx.link.allow_downloads, expiresAt: ctx.link.expires_at });
}
