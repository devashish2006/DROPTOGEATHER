import crypto from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"; // no look-alikes

/**
 * Cryptographically random, unbiased public slug.
 * 14 chars from a 57-symbol alphabet ≈ 81 bits of entropy: not guessable or enumerable.
 */
export function generateSlug(length = 14) {
  const out = [];
  const max = 256 - (256 % ALPHABET.length); // rejection sampling to avoid modulo bias
  while (out.length < length) {
    const bytes = crypto.randomBytes(length * 2);
    for (const b of bytes) {
      if (b < max) out.push(ALPHABET[b % ALPHABET.length]);
      if (out.length === length) break;
    }
  }
  return out.join("");
}

/** Random object key. The user's filename is never part of the storage key. */
export function generateObjectKey(eventId, extension, folder = "uploads") {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const ext = extension ? `.${extension}` : "";
  return `events/${eventId}/${folder}/${yyyy}/${mm}/${crypto.randomUUID()}${ext}`;
}

export function eventPrefix(eventId) {
  return `events/${eventId}/`;
}
