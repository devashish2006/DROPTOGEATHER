import { test } from "node:test";
import assert from "node:assert/strict";
import { eventCreateSchema, storageConnectionSchema, uploadInitSchema, fileIdsSchema, gbToBytes } from "@/lib/validation/schemas";

test("storage connection validation (R2)", () => {
  const ok = storageConnectionSchema.safeParse({
    provider: "cloudflare_r2",
    endpoint: "https://0123456789ABCDEF0123456789abcdef.r2.cloudflarestorage.com",
    accessKeyId: "abcdef0123456789abcdef0123456789",
    secretAccessKey: "x".repeat(64),
    bucketName: "My-Bucket",
  });
  assert.equal(ok.success, true);
  assert.equal(ok.data.endpoint, "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com");
  assert.equal(ok.data.bucketName, "my-bucket");

  assert.equal(storageConnectionSchema.safeParse({ ...ok.data, endpoint: "not-hex" }).success, false);
  assert.equal(storageConnectionSchema.safeParse({ ...ok.data, bucketName: "a" }).success, false);
  assert.equal(storageConnectionSchema.safeParse({ ...ok.data, bucketName: "bad_name!" }).success, false);
  assert.equal(storageConnectionSchema.safeParse({ ...ok.data, provider: "dropbox" }).success, false);
});

test("event creation accepts an optional storage connection id", () => {
  const id = "0b0e2c43-2f0c-4a43-a7d8-5a3f0c3c9e11";
  assert.equal(eventCreateSchema.safeParse({ title: "Wedding", storageConnectionId: id }).data.storageConnectionId, id);
  assert.equal(eventCreateSchema.safeParse({ title: "Wedding", storageConnectionId: "nope" }).success, false);
});

test("event creation validation", () => {
  assert.equal(eventCreateSchema.safeParse({ title: "Wedding", storageLimitGb: 5 }).success, true);
  assert.equal(eventCreateSchema.safeParse({ title: "x" }).success, false);
  assert.equal(eventCreateSchema.safeParse({ title: "Party", expiresAt: new Date(Date.now() - 1000).toISOString() }).success, false);
  assert.equal(eventCreateSchema.safeParse({ title: "Party", storageLimitGb: 0 }).success, false);
  assert.equal(gbToBytes(1), 1073741824);
});

test("upload init validation", () => {
  const base = { slug: "AbCdEfGhJk2345", files: [{ name: "a.jpg", size: 10 }] };
  assert.equal(uploadInitSchema.safeParse(base).success, true);
  assert.equal(uploadInitSchema.safeParse({ ...base, slug: "../../etc" }).success, false);
  assert.equal(uploadInitSchema.safeParse({ ...base, files: [] }).success, false);
  assert.equal(uploadInitSchema.safeParse({ ...base, files: Array(21).fill(base.files[0]) }).success, false);
  assert.equal(uploadInitSchema.safeParse({ ...base, files: [{ name: "a.jpg", size: -1 }] }).success, false);
});

test("file id lists must be UUIDs", () => {
  assert.equal(fileIdsSchema.safeParse({ fileIds: ["not-a-uuid"] }).success, false);
  assert.equal(fileIdsSchema.safeParse({ fileIds: ["7d6b1c3e-2c9a-4b7e-9f3a-1b2c3d4e5f60"] }).success, true);
});
