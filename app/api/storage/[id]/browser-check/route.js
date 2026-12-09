import crypto from "node:crypto";
import { apiError, json, readJson, requireUser } from "@/lib/utils/api";
import { PROBE_PREFIX } from "@/lib/storage";
import { getStorageForConnection, StorageCredentialsError } from "@/lib/storage/connections";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

const PROBE_KEY = new RegExp(`^${PROBE_PREFIX.replace(".", "\\.")}browser-check-[0-9a-f-]{36}\\.txt$`);

/**
 * Check that browsers can upload straight to this bucket (CORS), which a server-side test can't prove.
 *   { phase: "start" }        -> a presigned PUT URL for a tiny probe object
 *   { phase: "finish", key }  -> confirms the probe arrived, then deletes it
 */
export async function POST(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const userId = auth.user.id;
  const { id } = await params;

  const body = (await readJson(request)) || {};

  let storage;
  try {
    storage = await getStorageForConnection({ connectionId: id, userId });
  } catch (e) {
    if (e instanceof StorageCredentialsError) return apiError(e.message, 409);
    throw e;
  }
  if (!storage) return apiError("Connection not found", 404);

  if (body.phase === "start") {
    const limited = await enforceRateLimits(
      [[`storage-test:${userId}`, LIMITS.storageTestPerUser]],
      "Too many connection tests. Please wait a few minutes."
    );
    if (limited) return limited;
    const key = `${PROBE_PREFIX}browser-check-${crypto.randomUUID()}.txt`;
    try {
      const upload = await storage.generateUploadUrl(key, { contentType: "text/plain", expiresIn: 120 });
      return json({ key, upload });
    } catch {
      return apiError("Could not create a test upload URL. Run “Test connection” first.", 502);
    }
  }

  if (body.phase === "finish") {
    const key = String(body.key || "");
    if (!PROBE_KEY.test(key)) return apiError("Invalid probe reference", 422);
    let arrived = false;
    try {
      arrived = Boolean(await storage.getFileMetadata(key));
    } catch {
      arrived = false;
    }
    await storage.deleteFile(key).catch(() => {});
    return json({ ok: arrived });
  }

  return apiError("Invalid request", 422);
}
