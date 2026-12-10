import { createAdminClient } from "@/lib/supabase/admin";
import { apiError, json, readJson, requireUser } from "@/lib/utils/api";
import { makeStorageConnectionSchema, zodMessage } from "@/lib/validation/schemas";
import { encryptSecret } from "@/lib/security/encryption";
import { createStorageProvider } from "@/lib/storage";
import {
  countEventsUsingConnection,
  getConnectionConfig,
  getConnectionRow,
  isSameTarget,
  PUBLIC_CONNECTION_COLUMNS,
  StorageCredentialsError,
  successMessage,
  toPublicConnection,
} from "@/lib/storage/connections";
import { enforceRateLimits, LIMITS } from "@/lib/security/rate-limit";
import { logActivity } from "@/lib/activity/server";

export const runtime = "nodejs";

const updateSchema = makeStorageConnectionSchema({ requireSecret: false });

export async function GET(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const { id } = await params;
  const row = await getConnectionRow(id, auth.user.id);
  if (!row) return apiError("Connection not found", 404);
  return json({ connection: toPublicConnection(row, await countEventsUsingConnection(id, auth.user.id)) });
}

/**
 * Rename a connection or replace its credentials.
 * New credentials are tested before they are saved. A blank secret keeps the saved one,
 * but only while the bucket and key id are unchanged. The bucket, endpoint and region
 * can't change while events use the connection, because their files live there.
 */
export async function PATCH(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const userId = auth.user.id;
  const { id } = await params;

  let saved;
  try {
    saved = await getConnectionConfig({ connectionId: id, userId });
  } catch (e) {
    if (!(e instanceof StorageCredentialsError)) throw e;
    saved = { undecryptable: true };
  }
  const row = await getConnectionRow(id, userId);
  if (!row) return apiError("Connection not found", 404);

  const parsed = updateSchema.safeParse({ ...(await readJson(request)), provider: row.provider });
  if (!parsed.success) return apiError(zodMessage(parsed.error), 422);
  const input = parsed.data;

  const savedTarget = {
    provider: row.provider,
    endpoint: row.endpoint,
    region: row.region,
    bucketName: row.bucket_name,
    accessKeyId: row.access_key_id,
  };
  const sameTarget = isSameTarget(savedTarget, input);
  const admin = createAdminClient();

  // Rename only: nothing to test.
  if (sameTarget && !input.secretAccessKey) {
    const { data, error } = await admin
      .from("storage_connections")
      .update({ name: input.name })
      .eq("id", id)
      .eq("user_id", userId)
      .select(PUBLIC_CONNECTION_COLUMNS)
      .single();
    if (error) return apiError("Could not update the connection", 500);
    return json({ connection: toPublicConnection(data, await countEventsUsingConnection(id, userId)) });
  }

  const sameBucket =
    savedTarget.endpoint === input.endpoint &&
    (savedTarget.region || null) === (input.region || null) &&
    savedTarget.bucketName === input.bucketName;
  const eventCount = await countEventsUsingConnection(id, userId);
  if (!sameBucket && eventCount > 0) {
    return apiError(
      `${eventCount} event${eventCount === 1 ? " stores" : "s store"} files in this bucket. You can replace the keys, but to use a different bucket add a new connection instead.`,
      409,
      "IN_USE"
    );
  }

  let secretAccessKey = input.secretAccessKey;
  // The saved secret may be reused for the same key id (S3) or the same project (Supabase).
  const sameKey =
    row.provider === "supabase" ? savedTarget.endpoint === input.endpoint : savedTarget.accessKeyId === input.accessKeyId;
  if (!secretAccessKey && sameKey && saved && !saved.undecryptable) secretAccessKey = saved.secretAccessKey;
  if (!secretAccessKey) {
    if (saved?.undecryptable) return apiError("Enter the secret key again: the saved one can't be decrypted.", 422);
    return apiError(
      row.provider === "supabase" ? "Enter the secret key for this project." : "Enter the Secret Access Key for this Access Key ID.",
      422
    );
  }

  const limited = await enforceRateLimits(
    [[`storage-test:${userId}`, LIMITS.storageTestPerUser]],
    "Too many connection attempts. Please wait a few minutes."
  );
  if (limited) return limited;

  const config = { ...input, secretAccessKey };
  const test = await createStorageProvider(config).testConnection();
  if (!test.ok) return apiError(test.message, 422, test.code);

  const { data, error } = await admin
    .from("storage_connections")
    .update({
      name: input.name,
      endpoint: input.endpoint,
      region: input.region,
      bucket_name: input.bucketName,
      access_key_id: input.accessKeyId,
      encrypted_secret_access_key: encryptSecret(secretAccessKey, userId),
      connection_status: "connected",
      last_verified_at: new Date().toISOString(),
      last_error: null,
    })
    .eq("id", id)
    .eq("user_id", userId)
    .select(PUBLIC_CONNECTION_COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505") return apiError("Another connection already uses this bucket.", 409, "DUPLICATE");
    return apiError("Could not save the connection", 500);
  }

  return json({ connection: toPublicConnection(data, eventCount), message: successMessage(config, test.warnings) });
}

/** Remove a connection. Only allowed when no events use it (their files live in that bucket). */
export async function DELETE(request, { params }) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const userId = auth.user.id;
  const { id } = await params;

  const row = await getConnectionRow(id, userId);
  if (!row) return apiError("Connection not found", 404);

  const count = await countEventsUsingConnection(id, userId);
  if (count > 0) {
    return apiError(
      `${count} event${count === 1 ? " uses" : "s use"} this connection. Delete ${count === 1 ? "it" : "them"} first, or keep the connection and choose another one for new events.`,
      409,
      "IN_USE"
    );
  }

  const admin = createAdminClient();
  const { error } = await admin.from("storage_connections").delete().eq("id", id).eq("user_id", userId);
  if (error) {
    // 23503: an event was created with this connection in the meantime.
    if (error.code === "23503") return apiError("An event uses this connection.", 409, "IN_USE");
    return apiError("Could not remove the connection", 500);
  }
  logActivity(request.headers, { userId, action: "storage_removed", details: { provider: row.provider, bucket: row.bucket_name } });
  return json({ ok: true });
}
