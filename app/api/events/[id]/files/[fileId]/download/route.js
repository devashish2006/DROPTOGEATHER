import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, getOwnedEvent, requireUser } from "@/lib/utils/api";
import { getStorageForConnection, StorageCredentialsError } from "@/lib/storage/connections";

export const runtime = "nodejs";

/** Authorize, then redirect to a 5-minute presigned download URL for one file. */
export async function GET(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const { id, fileId } = await params;

  const event = await getOwnedEvent(id, auth.user.id, "id, storage_connection_id");
  if (!event) return apiError("Event not found", 404);
  if (!/^[0-9a-f-]{36}$/i.test(fileId)) return apiError("File not found", 404);

  const admin = createAdminClient();
  const { data: file } = await admin
    .from("uploaded_files")
    .select("object_key, original_filename, mime_type")
    .eq("id", fileId)
    .eq("event_id", id)
    .eq("upload_status", "completed")
    .maybeSingle();
  if (!file) return apiError("File not found", 404);

  try {
    const storage = await getStorageForConnection({ userId: auth.user.id, connectionId: event.storage_connection_id });
    if (!storage) return apiError("Storage connection missing", 409);
    const url = await storage.generateDownloadUrl(file.object_key, {
      filename: file.original_filename,
      disposition: "attachment",
      contentType: file.mime_type,
      expiresIn: 300,
    });
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof StorageCredentialsError) return apiError(e.message, 409);
    return apiError("Could not create a download link", 502);
  }
}
