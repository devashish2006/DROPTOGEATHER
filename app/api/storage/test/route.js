import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, json, readJson, requireUser } from "@/lib/utils/api";
import { makeStorageConnectionSchema, zodMessage } from "@/lib/validation/schemas";
import { createStorageProvider } from "@/lib/storage";
import { getConnectionConfig, isSameTarget, isUuid, StorageCredentialsError, successMessage } from "@/lib/storage/connections";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

const formSchema = makeStorageConnectionSchema({ requireSecret: false });

/**
 * Test storage credentials without saving them.
 * - { connectionId }: re-test a saved connection and refresh its status.
 * - { provider, endpoint, ... }: test submitted values. With { connectionId } and a blank
 *   secret, the saved secret is used, but only for the same key id (S3) or project (Supabase).
 */
export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const userId = auth.user.id;

  const limited = await enforceRateLimits(
    [[`storage-test:${userId}`, LIMITS.storageTestPerUser]],
    "Too many connection tests. Please wait a few minutes."
  );
  if (limited) return limited;

  const body = (await readJson(request)) || {};
  const connectionId = body.connectionId;
  if (connectionId !== undefined && !isUuid(connectionId)) return apiError("Connection not found", 404);

  let saved = null;
  if (connectionId) {
    try {
      saved = await getConnectionConfig({ connectionId, userId });
    } catch (e) {
      if (e instanceof StorageCredentialsError) return apiError(e.message, 409);
      throw e;
    }
    if (!saved) return apiError("Connection not found", 404);
  }

  let config;
  let updatesSaved = false;
  if (saved && !body.provider) {
    config = saved;
    updatesSaved = true;
  } else {
    const parsed = formSchema.safeParse({ ...body, provider: saved ? saved.provider : body.provider });
    if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
    const input = parsed.data;
    let secretAccessKey = input.secretAccessKey;
    if (!secretAccessKey) {
      const sameKey =
        saved && (saved.provider === "supabase" ? saved.endpoint === input.endpoint : saved.accessKeyId === input.accessKeyId);
      if (!sameKey) return apiError("Enter the secret key to test these credentials.", 422);
      secretAccessKey = saved.secretAccessKey;
      updatesSaved = isSameTarget(saved, input);
    }
    config = { ...input, secretAccessKey };
  }

  const storage = createStorageProvider(config);
  const result = await storage.testConnection();

  if (updatesSaved) {
    await createAdminClient()
      .from("storage_connections")
      .update({
        connection_status: result.ok ? "connected" : "error",
        ...(result.ok ? { last_verified_at: new Date().toISOString() } : {}),
        last_error: result.ok ? null : result.message,
      })
      .eq("id", saved.connectionId)
      .eq("user_id", userId);
  }

  if (!result.ok) return json({ ok: false, error: result.message, code: result.code });
  return json({ ok: true, message: successMessage(config, result.warnings), warnings: result.warnings || [] });
}
