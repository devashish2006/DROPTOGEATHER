import crypto from "node:crypto";
import { Readable } from "node:stream";
import { createClient } from "@supabase/supabase-js";
import { assertEventPrefix, DOWNLOAD_URL_TTL_SECONDS, PROBE_PREFIX, StorageProvider } from "./base";
import { describeStorageError } from "./errors";
import { getMaxFileBytes } from "../validation/files";

/** Supabase signed upload URLs have a fixed lifetime set by Supabase Storage. */
export const SUPABASE_UPLOAD_URL_TTL_SECONDS = 2 * 60 * 60;

/**
 * Supabase Storage through its native Storage API, in the organizer's OWN Supabase
 * project (never DropTogether's). Authenticates with that project's secret /
 * service_role key, which stays on the server. Browsers only receive signed,
 * single-object upload and download URLs.
 *
 * Supabase Storage allows cross-origin requests by default, so no CORS setup is needed.
 */
export class SupabaseStorageProvider extends StorageProvider {
  static id = "supabase";

  #secret;
  #client = null;

  constructor(config) {
    super(config);
    this.#secret = config.secretAccessKey;
  }

  createClient() {
    return createClient(this.endpoint, this.#secret, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { "X-Client-Info": "droptogether-byos" } },
    });
  }

  get bucket() {
    if (!this.#client) this.#client = this.createClient();
    return this.#client.storage.from(this.bucketName);
  }

  async uploadFile(key, body, { contentType = "application/octet-stream" } = {}) {
    const { error } = await this.bucket.upload(key, body, { contentType, upsert: false });
    if (error) throw error;
  }

  /**
   * Signed upload URL for one new object (no overwrite: upsert is not enabled).
   * The browser PUTs the raw file with its Content-Type, exactly like an S3 presigned URL.
   */
  async generateUploadUrl(key, { contentType }) {
    const { data, error } = await this.bucket.createSignedUploadUrl(key);
    if (error) throw error;
    return {
      url: data.signedUrl,
      method: "PUT",
      headers: { "Content-Type": contentType },
      expiresIn: SUPABASE_UPLOAD_URL_TTL_SECONDS,
    };
  }

  async generateDownloadUrl(key, { filename, disposition = "inline", expiresIn = DOWNLOAD_URL_TTL_SECONDS } = {}) {
    const options = disposition === "attachment" ? { download: filename || true } : undefined;
    const { data, error } = await this.bucket.createSignedUrl(key, expiresIn, options);
    if (error) throw error;
    return data.signedUrl;
  }

  async generateDownloadUrls(keys, { expiresIn = DOWNLOAD_URL_TTL_SECONDS } = {}) {
    const out = new Map();
    if (!keys.length) return out;
    const { data, error } = await this.bucket.createSignedUrls(keys, expiresIn);
    if (error) return super.generateDownloadUrls(keys, { expiresIn }); // fall back to one-by-one
    for (const item of data || []) if (item.signedUrl && !item.error) out.set(item.path, item.signedUrl);
    return out;
  }

  async getFileMetadata(key) {
    const { data, error } = await this.bucket.info(key);
    if (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
    const size = Number(data?.size ?? data?.metadata?.size ?? 0);
    return {
      size,
      contentType: data?.contentType ?? data?.metadata?.mimetype,
      etag: data?.etag ?? data?.metadata?.eTag,
      lastModified: data?.lastModified ?? data?.updatedAt,
    };
  }

  /** Fetch a short-lived signed URL server-side and read at most `length` bytes. */
  async readFileStart(key, length = 64) {
    const url = await this.generateDownloadUrl(key, { expiresIn: 60 });
    const res = await fetch(url, { headers: { Range: `bytes=0-${length - 1}` }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok || !res.body) throw Object.assign(new Error("Could not read object"), { status: res.status });

    // A server may ignore Range: stop reading as soon as we have enough bytes.
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (total < length) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        total += value.byteLength;
      }
    } finally {
      reader.cancel().catch(() => {});
    }
    const out = new Uint8Array(Math.min(total, length));
    let offset = 0;
    for (const chunk of chunks) {
      const slice = chunk.subarray(0, out.length - offset);
      out.set(slice, offset);
      offset += slice.byteLength;
      if (offset >= out.length) break;
    }
    return out;
  }

  async getFileStream(key) {
    const url = await this.generateDownloadUrl(key, { expiresIn: 600 });
    const res = await fetch(url);
    if (!res.ok || !res.body) throw Object.assign(new Error("Could not read object"), { status: res.status });
    return Readable.fromWeb(res.body);
  }

  async deleteFile(key) {
    const { error } = await this.bucket.remove([key]);
    if (error) throw error;
  }

  async deleteFiles(keys) {
    const failed = [];
    for (let i = 0; i < keys.length; i += 1000) {
      const batch = keys.slice(i, i + 1000);
      const { error } = await this.bucket.remove(batch);
      if (error) failed.push(...batch);
    }
    return failed;
  }

  /** Supabase lists one folder level at a time, so walk the tree under the prefix. */
  async listAllFiles(prefix) {
    const keys = [];
    const folders = [prefix.replace(/\/$/, "")];
    while (folders.length) {
      const folder = folders.pop();
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await this.bucket.list(folder, { limit: 1000, offset });
        if (error) throw error;
        for (const entry of data || []) {
          const path = `${folder}/${entry.name}`;
          // Folders are returned as entries without an id.
          if (entry.id === null || entry.id === undefined) folders.push(path);
          else keys.push(path);
        }
        if (!data || data.length < 1000) break;
      }
    }
    return keys;
  }

  async deletePrefix(prefix) {
    assertEventPrefix(prefix);
    const keys = await this.listAllFiles(prefix);
    return keys.length ? this.deleteFiles(keys) : [];
  }

  /**
   * Bucket exists and is private -> upload probe -> read metadata -> signed download -> delete probe.
   */
  async testConnection() {
    const client = this.createClient();
    const storage = client.storage;
    const bucket = storage.from(this.bucketName);
    const probeKey = `${PROBE_PREFIX}connection-test-${crypto.randomUUID()}.txt`;
    try {
      const { data: info, error: bucketError } = await storage.getBucket(this.bucketName);
      if (bucketError) throw bucketError;
      if (info?.public) {
        return {
          ok: false,
          code: "BUCKET_PUBLIC",
          message: "This bucket is public, so anyone with a file's URL could open it. Make it private in Supabase (bucket → Edit), then try again.",
        };
      }

      const { error: upError } = await bucket.upload(probeKey, "DropTogether connection test", { contentType: "text/plain", upsert: false });
      if (upError) throw upError;
      const { error: infoError } = await bucket.info(probeKey);
      if (infoError) throw infoError;
      const { error: signError } = await bucket.createSignedUrl(probeKey, 30);
      if (signError) throw signError;
      const { error: rmError } = await bucket.remove([probeKey]);
      if (rmError) throw rmError;

      const warnings = [];
      const limit = Number(info?.file_size_limit || 0);
      if (limit && limit < getMaxFileBytes()) {
        warnings.push(`This bucket limits files to ${Math.round(limit / (1024 * 1024))} MB, so larger files will be rejected.`);
      }
      const mimes = info?.allowed_mime_types;
      if (Array.isArray(mimes) && mimes.length && !mimes.some((m) => /^(image|video)\/|^\*\/\*$/.test(m))) {
        warnings.push("This bucket's allowed MIME types don't include images or videos.");
      }
      return { ok: true, warnings };
    } catch (error) {
      return { ok: false, ...describeStorageError(error, this.providerId) };
    } finally {
      // Best effort: never leave a probe behind.
      bucket.remove([probeKey]).catch(() => {});
    }
  }
}

function isNotFound(error) {
  const status = Number(error?.status || 0);
  const statusCode = String(error?.statusCode || "");
  if (status === 404 || statusCode === "404" || error?.code === "NoSuchKey") return true;
  return /object not found|not_found/i.test(String(error?.message || "")) && !/bucket/i.test(String(error?.message || ""));
}
