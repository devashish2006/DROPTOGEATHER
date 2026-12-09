import "server-only";
import { sniffMediaType } from "@/lib/validation/files";

/**
 * Verify an object that a browser claims to have uploaded.
 * Never trust the client: confirm it exists, check its real size, and detect
 * its real type from the file signature.
 *
 * @param {import("./base").StorageProvider} storage
 * @returns {Promise<{ ok: true, size: number, mime: string, kind: string } | { ok: false, reason: string }>}
 */
export async function verifyUploadedObject(storage, key, { expectedSize, maxBytes, allowedMimes }) {
  const head = await storage.getFileMetadata(key);
  if (!head) return { ok: false, reason: "NOT_FOUND" };
  if (head.size <= 0) return { ok: false, reason: "EMPTY" };
  if (head.size > maxBytes) return { ok: false, reason: "FILE_TOO_LARGE" };
  if (expectedSize != null && head.size !== Number(expectedSize)) return { ok: false, reason: "SIZE_MISMATCH" };

  const bytes = await storage.readFileStart(key, 64);
  const detected = sniffMediaType(bytes);
  if (!detected) return { ok: false, reason: "UNSUPPORTED_TYPE" };
  if (allowedMimes && !allowedMimes.includes(detected.mime)) return { ok: false, reason: "UNSUPPORTED_TYPE" };

  return { ok: true, size: head.size, mime: detected.mime, kind: detected.kind };
}
