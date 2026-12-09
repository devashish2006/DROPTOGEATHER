import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError } from "@/lib/utils/api";
import { authorizeGalleryRequest } from "@/lib/gallery/server";

export const runtime = "nodejs";

/**
 * Download one ORIGINAL file through a public gallery link.
 * Authorizes the link (active, not expired, downloads allowed), checks the file belongs
 * to the link's event, then redirects to a 5-minute signed URL that serves the stored
 * object unchanged with its original filename.
 */
export async function GET(request, { params }) {
  const { token, fileId } = await params;
  const ctx = await authorizeGalleryRequest(request, token, { kind: "download" });
  if (ctx.response) return ctx.response;

  if (!/^[0-9a-f-]{36}$/i.test(fileId)) return apiError("File not found", 404);

  const admin = createAdminClient();
  const { data: file } = await admin
    .from("uploaded_files")
    .select("object_key, original_filename, mime_type")
    .eq("id", fileId)
    .eq("event_id", ctx.event.id)
    .eq("upload_status", "completed")
    .maybeSingle();
  if (!file) return apiError("File not found", 404);

  try {
    const url = await ctx.storage.generateDownloadUrl(file.object_key, {
      filename: file.original_filename,
      disposition: "attachment",
      contentType: file.mime_type,
      expiresIn: 300,
    });
    return NextResponse.redirect(url, {
      status: 302,
      headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
  } catch {
    return apiError("Could not create a download link", 502);
  }
}
