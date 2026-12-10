import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, json, readJson, requireUser } from "@/lib/utils/api";
import { storageConnectionSchema, zodMessage } from "@/lib/validation/schemas";
import { encryptSecret } from "@/lib/security/encryption";
import { createStorageProvider } from "@/lib/storage";
import { listConnectionsForUser, PUBLIC_CONNECTION_COLUMNS, successMessage, toPublicConnection } from "@/lib/storage/connections";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";
import { logActivity } from "@/lib/activity/server";

export const runtime = "nodejs";

const MAX_CONNECTIONS = 20;

/** The organizer's storage connections (never includes secrets). */
export async function GET(request) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  try {
    return json({ connections: await listConnectionsForUser(auth.user.id) });
  } catch {
    return apiError("Could not load storage connections", 500);
  }
}

/**
 * Add a storage connection. Credentials are tested end-to-end first; only working
 * credentials are saved, with the secret encrypted (AES-256-GCM).
 */
export async function POST(request) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const userId = auth.user.id;

  const parsed = storageConnectionSchema.safeParse(await readJson(request));
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const input = parsed.data;

  const limited = await enforceRateLimits(
    [[`storage-test:${userId}`, LIMITS.storageTestPerUser]],
    "Too many connection attempts. Please wait a few minutes."
  );
  if (limited) return limited;

  const admin = createAdminClient();
  const { data: existing, error: listError } = await admin
    .from("storage_connections")
    .select("id, provider, endpoint, bucket_name")
    .eq("user_id", userId);
  if (listError) return apiError("Could not load storage connections", 500);
  if (existing.length >= MAX_CONNECTIONS) {
    return apiError(`You can have up to ${MAX_CONNECTIONS} storage connections. Remove one you no longer use.`, 409);
  }
  if (existing.some((c) => c.provider === input.provider && c.endpoint === input.endpoint && c.bucket_name === input.bucketName)) {
    return apiError("This bucket is already connected. Edit that connection to replace its credentials.", 409, "DUPLICATE");
  }

  const storage = createStorageProvider(input);
  const test = await storage.testConnection();
  if (!test.ok) return apiError(test.message, 422, test.code);

  const { data, error } = await admin
    .from("storage_connections")
    .insert({
      user_id: userId,
      name: input.name,
      provider: input.provider,
      endpoint: input.endpoint,
      region: input.region,
      bucket_name: input.bucketName,
      access_key_id: input.accessKeyId,
      encrypted_secret_access_key: encryptSecret(input.secretAccessKey, userId),
      connection_status: "connected",
      last_verified_at: new Date().toISOString(),
      last_error: null,
    })
    .select(PUBLIC_CONNECTION_COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505") return apiError("This bucket is already connected.", 409, "DUPLICATE");
    return apiError("Could not save the storage connection", 500);
  }

  logActivity(request.headers, { userId, action: "storage_connected", details: { provider: data.provider, bucket: data.bucket_name } });
  return json({ connection: toPublicConnection(data, 0), message: successMessage(input, test.warnings) }, { status: 201 });
}
