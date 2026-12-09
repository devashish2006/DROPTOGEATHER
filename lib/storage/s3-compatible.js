import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  assertEventPrefix,
  contentDisposition,
  DOWNLOAD_URL_TTL_SECONDS,
  PROBE_PREFIX,
  StorageProvider,
  UPLOAD_URL_TTL_SECONDS,
} from "./base";
import { describeStorageError } from "./errors";

/** S3 clients cached per credential set within a warm serverless instance. */
const clients = new Map();

/**
 * Shared implementation for providers that speak the S3 API (AWS SDK v3).
 * Subclasses decide the signing region and addressing style.
 */
export class S3CompatibleProvider extends StorageProvider {
  #secret;
  #client = null;

  constructor(config) {
    super(config);
    if (!config.accessKeyId) throw new Error("Access Key ID is required");
    this.#secret = config.secretAccessKey;
  }

  /** Region used to sign requests. */
  get signingRegion() {
    return this.region || "us-east-1";
  }

  /** Path-style (https://host/bucket/key) vs virtual-hosted (https://bucket.host/key). */
  get forcePathStyle() {
    return true;
  }

  createClient() {
    return new S3Client({
      region: this.signingRegion,
      endpoint: this.endpoint,
      credentials: { accessKeyId: this.accessKeyId, secretAccessKey: this.#secret },
      forcePathStyle: this.forcePathStyle,
      // Only compute checksums when an operation requires them. Recent SDK versions
      // otherwise add CRC32 checksum parameters to presigned PUT URLs that a browser
      // cannot satisfy, which breaks direct uploads.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      maxAttempts: 2,
    });
  }

  get client() {
    if (this.#client) return this.#client;
    const id = crypto
      .createHash("sha256")
      .update([this.providerId, this.endpoint, this.signingRegion, this.forcePathStyle, this.accessKeyId, this.#secret].join("\n"))
      .digest("hex");
    let client = clients.get(id);
    if (!client) {
      client = this.createClient();
      clients.set(id, client);
      if (clients.size > 50) {
        const oldest = clients.keys().next().value;
        clients.get(oldest)?.destroy();
        clients.delete(oldest);
      }
    }
    this.#client = client;
    return client;
  }

  async uploadFile(key, body, { contentType = "application/octet-stream" } = {}) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucketName, Key: key, Body: body, ContentType: contentType }));
  }

  /** The Content-Type is signed, so the browser must send exactly it. */
  async generateUploadUrl(key, { contentType, expiresIn = UPLOAD_URL_TTL_SECONDS }) {
    const command = new PutObjectCommand({ Bucket: this.bucketName, Key: key, ContentType: contentType });
    const url = await getSignedUrl(this.client, command, {
      expiresIn,
      signableHeaders: new Set(["content-type"]),
    });
    return { url, method: "PUT", headers: { "Content-Type": contentType }, expiresIn };
  }

  async generateDownloadUrl(key, { filename, disposition = "inline", contentType, expiresIn = DOWNLOAD_URL_TTL_SECONDS } = {}) {
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      ResponseContentDisposition: filename ? contentDisposition(disposition, filename) : undefined,
      ResponseContentType: contentType,
    });
    return getSignedUrl(this.client, command, { expiresIn });
  }

  async getFileMetadata(key) {
    try {
      const res = await this.client.send(new HeadObjectCommand({ Bucket: this.bucketName, Key: key }));
      return { size: Number(res.ContentLength ?? 0), contentType: res.ContentType, etag: res.ETag, lastModified: res.LastModified };
    } catch (error) {
      const status = error?.$metadata?.httpStatusCode;
      if (status === 404 || error?.name === "NotFound" || error?.name === "NoSuchKey") return null;
      throw error;
    }
  }

  async readFileStart(key, length = 64) {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucketName, Key: key, Range: `bytes=0-${length - 1}` }));
    const bytes = await res.Body.transformToByteArray();
    return bytes.subarray(0, length);
  }

  async getFileStream(key) {
    const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucketName, Key: key }));
    return res.Body;
  }

  async deleteFile(key) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucketName, Key: key }));
  }

  /** Batch delete (1000 per request), falling back to single deletes if the batch call is rejected. */
  async deleteFiles(keys) {
    const failed = [];
    for (let i = 0; i < keys.length; i += 1000) {
      const batch = keys.slice(i, i + 1000);
      try {
        const res = await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucketName,
            Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
          })
        );
        (res.Errors || []).forEach((e) => failed.push(e.Key));
      } catch {
        failed.push(...(await super.deleteFiles(batch)));
      }
    }
    return failed;
  }

  async listFiles({ prefix, cursor, maxKeys = 1000 }) {
    const res = await this.client.send(
      new ListObjectsV2Command({ Bucket: this.bucketName, Prefix: prefix, ContinuationToken: cursor, MaxKeys: maxKeys })
    );
    return {
      objects: (res.Contents || []).map((o) => ({ key: o.Key, size: Number(o.Size ?? 0), lastModified: o.LastModified })),
      nextCursor: res.IsTruncated ? res.NextContinuationToken : null,
    };
  }

  async deletePrefix(prefix) {
    assertEventPrefix(prefix);
    let cursor;
    const failed = [];
    do {
      const page = await this.listFiles({ prefix, cursor });
      if (page.objects.length) failed.push(...(await this.deleteFiles(page.objects.map((o) => o.key))));
      cursor = page.nextCursor;
    } while (cursor);
    return failed;
  }

  /**
   * End-to-end check: HeadBucket -> PutObject (tiny probe) -> HeadObject -> ranged GetObject -> DeleteObject.
   * Uses a fresh client so cached clients are never reused while testing new credentials.
   */
  async testConnection() {
    const client = this.createClient();
    const probeKey = `${PROBE_PREFIX}connection-test-${crypto.randomUUID()}.txt`;
    try {
      await client.send(new HeadBucketCommand({ Bucket: this.bucketName }));
      await client.send(
        new PutObjectCommand({ Bucket: this.bucketName, Key: probeKey, Body: "DropTogether connection test", ContentType: "text/plain" })
      );
      await client.send(new HeadObjectCommand({ Bucket: this.bucketName, Key: probeKey }));
      const got = await client.send(new GetObjectCommand({ Bucket: this.bucketName, Key: probeKey, Range: "bytes=0-3" }));
      await got.Body?.transformToByteArray?.();
      await client.send(new DeleteObjectCommand({ Bucket: this.bucketName, Key: probeKey }));
      return { ok: true };
    } catch (error) {
      return { ok: false, ...describeStorageError(error, this.providerId) };
    } finally {
      client.destroy();
    }
  }
}
