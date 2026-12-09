import { createAdminClient } from "@/lib/supabase/admin";
import { apiError } from "@/lib/utils/api";
import { authorizeGalleryRequest } from "@/lib/gallery/server";
import { parseZipForm, streamZipResponse, ZIP_MAX_FILES } from "@/lib/events/zip";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Stream a ZIP of selected files (or all files) of ONE event through a public gallery link.
 * Original bytes and filenames are preserved (entries are stored, never recompressed).
 * The link is re-validated when the request starts. Accepts a regular form POST:
 *   fileIds = "uuid,uuid,..."  or  all = "1"
 */
export async function POST(request, { params }) {
  const { token } = await params;
  const ctx = await authorizeGalleryRequest(request, token, { kind: "zip" });
  if (ctx.response) return ctx.response;

  const form = await parseZipForm(request);
  if (!form) return apiError("Invalid request", 400);
  const { all, ids } = form;
  if (!all && !ids.length) return apiError("Select at least one file", 422);

  const admin = createAdminClient();
  let query = admin
    .from("uploaded_files")
    .select("id, object_key, original_filename")
    .eq("event_id", ctx.event.id) // ids from any other event are silently ignored
    .eq("upload_status", "completed")
    .order("created_at", { ascending: true })
    .limit(ZIP_MAX_FILES);
  if (!all) query = query.in("id", ids.slice(0, ZIP_MAX_FILES));
  const { data: files, error } = await query;
  if (error) return apiError("Could not load files", 500);
  if (!files.length) return apiError("No files to download", 404);

  return streamZipResponse({ request, storage: ctx.storage, files, baseName: ctx.event.title });
}
