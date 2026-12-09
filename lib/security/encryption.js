import crypto from "node:crypto";

/**
 * AES-256-GCM encryption for storage provider secrets (S3 secret access keys,
 * Supabase secret keys).
 *
 * Ciphertext format: "v1:<iv b64url>:<auth tag b64url>:<ciphertext b64url>"
 * The owner's user id is bound as Additional Authenticated Data (AAD), so a
 * ciphertext copied onto another organizer's row fails to decrypt.
 *
 * The key comes from STORAGE_ENCRYPTION_KEY (32 bytes, base64 or 64-char hex;
 * the older name R2_ENCRYPTION_KEY is still accepted) and is never stored in the database.
 */

const VERSION = "v1";
const IV_BYTES = 12;

export function parseEncryptionKey(raw) {
  if (!raw || typeof raw !== "string") {
    throw new Error("STORAGE_ENCRYPTION_KEY is not set");
  }
  const value = raw.trim();
  let key;
  if (/^[0-9a-fA-F]{64}$/.test(value)) {
    key = Buffer.from(value, "hex");
  } else {
    key = Buffer.from(value, "base64");
  }
  if (key.length !== 32) {
    throw new Error("STORAGE_ENCRYPTION_KEY must decode to exactly 32 bytes (base64 or hex)");
  }
  return key;
}

function getKey(rawKey) {
  return parseEncryptionKey(rawKey ?? getConfiguredKey());
}

/** STORAGE_ENCRYPTION_KEY, falling back to the pre-multi-provider name R2_ENCRYPTION_KEY. */
export function getConfiguredKey() {
  return process.env.STORAGE_ENCRYPTION_KEY?.trim() || process.env.R2_ENCRYPTION_KEY?.trim() || undefined;
}

/**
 * @param {string} plaintext
 * @param {string} context  value bound as AAD (the owner's user id)
 * @param {string} [rawKey] override key (tests)
 */
export function encryptSecret(plaintext, context, rawKey) {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new Error("Nothing to encrypt");
  }
  if (!context) throw new Error("Encryption context is required");
  const key = getKey(rawKey);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(String(context), "utf8"));
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), data.toString("base64url")].join(":");
}

/**
 * @param {string} payload
 * @param {string} context  must match the value used at encryption time
 * @param {string} [rawKey]
 */
export function decryptSecret(payload, context, rawKey) {
  const parts = typeof payload === "string" ? payload.split(":") : [];
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Unsupported ciphertext format");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = getKey(rawKey);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
  decipher.setAAD(Buffer.from(String(context), "utf8"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const out = Buffer.concat([decipher.update(Buffer.from(dataB64, "base64url")), decipher.final()]);
  return out.toString("utf8");
}

/** Derive a purpose-specific HMAC key from the master key (never reuse the raw key). */
function deriveKey(purpose, rawKey) {
  return Buffer.from(crypto.hkdfSync("sha256", getKey(rawKey), Buffer.alloc(0), Buffer.from(purpose), 32));
}

/** HMAC token proving the caller is the one who received an upload authorization. */
export function signUploadToken(fileId, rawKey) {
  return crypto.createHmac("sha256", deriveKey("droptogether-upload-token", rawKey)).update(String(fileId)).digest("base64url");
}

export function verifyUploadToken(fileId, token, rawKey) {
  if (typeof token !== "string" || token.length === 0) return false;
  const expected = Buffer.from(signUploadToken(fileId, rawKey));
  const given = Buffer.from(token);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/** One-way hash of a client IP for rate limiting / abuse tracing without storing raw IPs. */
export function hashIdentifier(value, rawKey) {
  return crypto
    .createHmac("sha256", deriveKey("droptogether-ip-hash", rawKey))
    .update(String(value || "unknown"))
    .digest("base64url")
    .slice(0, 32);
}
