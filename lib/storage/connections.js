import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/security/encryption";
import { createStorageProvider } from "./index";
import { providerLabel } from "./providers";

/** Columns that are safe to return to the browser (never the encrypted secret). */
export const PUBLIC_CONNECTION_COLUMNS =
  "id, name, provider, endpoint, region, bucket_name, access_key_id, connection_status, last_verified_at, last_error, created_at, updated_at";

/** Mask an access key id for display: "a1b2…z9y8". */
export function maskKey(value) {
  if (!value) return "";
  return value.length <= 8 ? "••••" : `${value.slice(0, 4)}…${value.slice(-4)}`;
}

/** Browser-safe view of a connection row. */
export function toPublicConnection(row, eventCount) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name || providerLabel(row.provider),
    provider: row.provider,
    providerLabel: providerLabel(row.provider),
    endpoint: row.endpoint,
    region: row.region,
    bucketName: row.bucket_name,
    accessKeyId: row.access_key_id,
    accessKeyIdMasked: maskKey(row.access_key_id),
    status: row.connection_status,
    isConnected: row.connection_status === "connected",
    lastVerifiedAt: row.last_verified_at,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(eventCount !== undefined ? { eventCount } : {}),
  };
}

/** All of an organizer's connections (no secrets), newest first, with how many events use each. */
export async function listConnectionsForUser(userId) {
  const admin = createAdminClient();
  const [{ data, error }, { data: events }] = await Promise.all([
    admin.from("storage_connections").select(PUBLIC_CONNECTION_COLUMNS).eq("user_id", userId).order("created_at", { ascending: false }),
    admin.from("events").select("storage_connection_id").eq("user_id", userId),
  ]);
  if (error) throw new Error("Could not load storage connections");
  const counts = {};
  for (const e of events || []) counts[e.storage_connection_id] = (counts[e.storage_connection_id] || 0) + 1;
  return data.map((row) => toPublicConnection(row, counts[row.id] || 0));
}

/** One connection's metadata, only if owned by the user. */
export async function getConnectionRow(connectionId, userId) {
  if (!isUuid(connectionId)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("storage_connections")
    .select(PUBLIC_CONNECTION_COLUMNS)
    .eq("id", connectionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load storage connection");
  return data;
}

export async function countEventsUsingConnection(connectionId, userId) {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("events")
    .select("id", { count: "exact", head: true })
    .eq("storage_connection_id", connectionId)
    .eq("user_id", userId);
  if (error) throw new Error("Could not count events");
  return count ?? 0;
}

/**
 * Load and decrypt a connection's credentials, enforcing ownership in the query.
 * Returns the decrypted config for server code only. It must never be sent to a client or logged.
 *
 * @param {{ connectionId: string, userId: string }} opts
 */
export async function getConnectionConfig({ connectionId, userId }) {
  if (!userId) throw new Error("Owner is required to load storage credentials");
  if (!isUuid(connectionId)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("storage_connections")
    .select("id, user_id, provider, endpoint, region, bucket_name, access_key_id, encrypted_secret_access_key, connection_status")
    .eq("id", connectionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;

  let secretAccessKey;
  try {
    secretAccessKey = decryptSecret(data.encrypted_secret_access_key, data.user_id);
  } catch {
    // Wrong/rotated encryption key or tampered row. Do not leak details.
    throw new StorageCredentialsError(data.provider);
  }

  return {
    connectionId: data.id,
    status: data.connection_status,
    provider: data.provider,
    endpoint: data.endpoint,
    region: data.region,
    bucketName: data.bucket_name,
    accessKeyId: data.access_key_id,
    secretAccessKey,
  };
}

/**
 * Ready-to-use provider instance for a connection the user owns, or null if missing.
 * Throws StorageCredentialsError when the saved secret can't be decrypted.
 */
export async function getStorageForConnection({ connectionId, userId }) {
  const config = await getConnectionConfig({ connectionId, userId });
  return config ? createStorageProvider(config) : null;
}

/** True when normalized form input points at the same bucket with the same key id as a saved config. */
export function isSameTarget(saved, input) {
  return (
    !!saved &&
    saved.provider === input.provider &&
    saved.endpoint === input.endpoint &&
    (saved.region || null) === (input.region || null) &&
    saved.bucketName === input.bucketName &&
    (saved.accessKeyId || null) === (input.accessKeyId || null)
  );
}

/** Message shown after a successful connection test. */
export function successMessage(config, warnings = []) {
  const base = `Connected to “${config.bucketName}” on ${providerLabel(config.provider)}. Read, write and delete all work.`;
  return warnings.length ? `${base} Note: ${warnings.join(" ")}` : base;
}

export class StorageCredentialsError extends Error {
  constructor(provider) {
    super(`Saved ${providerLabel(provider)} credentials could not be decrypted. Re-enter them in Storage settings.`);
    this.name = "StorageCredentialsError";
  }
}

export function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || ""));
}
