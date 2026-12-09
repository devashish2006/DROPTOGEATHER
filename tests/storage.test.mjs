import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AmazonS3Provider,
  BackblazeB2Provider,
  CloudflareR2Provider,
  contentDisposition,
  createStorageProvider,
  describeStorageError,
  SupabaseStorageProvider,
} from "@/lib/storage";
import { normalizeConnectionInput } from "@/lib/storage/providers";
import { makeStorageConnectionSchema } from "@/lib/validation/schemas";
import { getEventState } from "@/lib/utils/events";

// Presigning is a local cryptographic operation: no network or real credentials needed.
const SECRET = "test-secret-not-real-test-secret-not-real";
const ACCOUNT = "0123456789abcdef0123456789abcdef";
const EVENT_ID = "0b0e2c43-2f0c-4a43-a7d8-5a3f0c3c9e11";

const r2 = () =>
  createStorageProvider({
    provider: "cloudflare_r2",
    endpoint: `https://${ACCOUNT}.r2.cloudflarestorage.com`,
    region: "auto",
    bucketName: "my-bucket",
    accessKeyId: "AKIAEXAMPLEEXAMPLE00",
    secretAccessKey: SECRET,
  });

function jwt(payload) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.signature`;
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

test("factory returns the implementation for each provider and rejects unknown ones", () => {
  assert.ok(r2() instanceof CloudflareR2Provider);
  assert.ok(
    createStorageProvider({
      provider: "amazon_s3", endpoint: "https://s3.eu-west-1.amazonaws.com", region: "eu-west-1",
      bucketName: "b-1", accessKeyId: "AKIAEXAMPLEEXAMPLE00", secretAccessKey: SECRET,
    }) instanceof AmazonS3Provider
  );
  assert.ok(
    createStorageProvider({
      provider: "backblaze_b2", endpoint: "https://s3.us-west-004.backblazeb2.com", region: "us-west-004",
      bucketName: "my-bucket", accessKeyId: "004a1b2c3d4e5f60000000001", secretAccessKey: SECRET,
    }) instanceof BackblazeB2Provider
  );
  assert.ok(
    createStorageProvider({
      provider: "supabase", endpoint: "https://abcdefghijklmnopqrst.supabase.co", bucketName: "uploads", secretAccessKey: "sb_secret_x",
    }) instanceof SupabaseStorageProvider
  );
  assert.throws(() => createStorageProvider({ provider: "ftp", endpoint: "x", bucketName: "x", secretAccessKey: "x" }));
});

test("provider instances never expose the secret", () => {
  const p = r2();
  assert.ok(!JSON.stringify(p).includes(SECRET));
  assert.ok(!Object.values(p).includes(SECRET));
});

// ---------------------------------------------------------------------------
// Presigned URLs (S3-compatible providers)
// ---------------------------------------------------------------------------

test("R2 presigned PUT is short-lived, scoped to one key, signs Content-Type, and has no checksum params", async () => {
  const key = `events/${EVENT_ID}/uploads/2026/12/uuid.jpg`;
  const { url, headers } = await r2().generateUploadUrl(key, { contentType: "image/jpeg" });
  const u = new URL(url);
  assert.equal(u.host, `${ACCOUNT}.r2.cloudflarestorage.com`);
  assert.equal(u.pathname, `/my-bucket/${key}`);
  assert.equal(u.searchParams.get("X-Amz-Expires"), "900");
  assert.match(u.searchParams.get("X-Amz-SignedHeaders"), /content-type/);
  assert.match(u.searchParams.get("X-Amz-Credential"), /\/auto\/s3\/aws4_request$/);
  assert.ok(!url.includes(SECRET), "secret must never appear in URLs");
  assert.ok(![...u.searchParams.keys()].some((k) => /checksum/i.test(k)), "browser PUTs can't satisfy SDK checksum params");
  assert.deepEqual(headers, { "Content-Type": "image/jpeg" });
});

test("Amazon S3 signs for the bucket's region with virtual-hosted URLs (path-style for dotted buckets)", async () => {
  const base = { provider: "amazon_s3", endpoint: "https://s3.ap-south-1.amazonaws.com", region: "ap-south-1", accessKeyId: "AKIAEXAMPLEEXAMPLE00", secretAccessKey: SECRET };
  const { url } = await createStorageProvider({ ...base, bucketName: "event-photos" }).generateUploadUrl("events/x/a.jpg", { contentType: "image/jpeg" });
  const u = new URL(url);
  assert.equal(u.host, "event-photos.s3.ap-south-1.amazonaws.com");
  assert.equal(u.pathname, "/events/x/a.jpg");
  assert.match(u.searchParams.get("X-Amz-Credential"), /\/ap-south-1\/s3\/aws4_request$/);

  const dotted = await createStorageProvider({ ...base, bucketName: "photos.example.com" }).generateUploadUrl("k.jpg", { contentType: "image/jpeg" });
  assert.equal(new URL(dotted.url).host, "s3.ap-south-1.amazonaws.com");
  assert.equal(new URL(dotted.url).pathname, "/photos.example.com/k.jpg");
});

test("Backblaze B2 signs for the endpoint's region with path-style URLs", async () => {
  const p = createStorageProvider({
    provider: "backblaze_b2", endpoint: "https://s3.eu-central-003.backblazeb2.com", region: "eu-central-003",
    bucketName: "Event-Photos", accessKeyId: "003a1b2c3d4e5f60000000001", secretAccessKey: SECRET,
  });
  const url = await p.generateDownloadUrl("events/x/a.mp4", { filename: "a.mp4", disposition: "attachment", expiresIn: 300 });
  const u = new URL(url);
  assert.equal(u.host, "s3.eu-central-003.backblazeb2.com");
  assert.equal(u.pathname, "/Event-Photos/events/x/a.mp4");
  assert.match(u.searchParams.get("X-Amz-Credential"), /\/eu-central-003\/s3\/aws4_request$/);
  assert.equal(u.searchParams.get("X-Amz-Expires"), "300");
});

test("presigned GET sets attachment disposition and expiry", async () => {
  const url = await r2().generateDownloadUrl("events/abc/uploads/x.mp4", {
    filename: "Wedding Dance 💃.mp4",
    disposition: "attachment",
    expiresIn: 300,
  });
  const u = new URL(url);
  assert.equal(u.searchParams.get("X-Amz-Expires"), "300");
  assert.match(u.searchParams.get("response-content-disposition"), /^attachment; filename="Wedding Dance _\.mp4"; filename\*=UTF-8''/);
});

test("content-disposition escapes quotes and non-ASCII", () => {
  assert.equal(contentDisposition("inline", 'a"b.jpg'), `inline; filename="a_b.jpg"; filename*=UTF-8''a%22b.jpg`);
});

test("deletePrefix refuses anything but a single event folder", async () => {
  const supabase = createStorageProvider({
    provider: "supabase", endpoint: "https://abcdefghijklmnopqrst.supabase.co", bucketName: "uploads", secretAccessKey: "sb_secret_x",
  });
  for (const p of [r2(), supabase]) {
    await assert.rejects(() => p.deletePrefix(""));
    await assert.rejects(() => p.deletePrefix("/"));
    await assert.rejects(() => p.deletePrefix("events/"));
    await assert.rejects(() => p.deletePrefix(`events/${EVENT_ID}`)); // missing trailing slash would match other ids
    await assert.rejects(() => p.deletePrefix("events/../"));
  }
});

// ---------------------------------------------------------------------------
// Input normalization (SSRF protection, per-provider rules)
// ---------------------------------------------------------------------------

test("R2: accepts the endpoint or a bare account id, rejects other hosts", () => {
  const ok = normalizeConnectionInput({
    provider: "cloudflare_r2", endpoint: ACCOUNT.toUpperCase(), bucketName: "My-Bucket", accessKeyId: "a".repeat(32), secretAccessKey: "s",
  });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.value.endpoint, `https://${ACCOUNT}.r2.cloudflarestorage.com`);
  assert.equal(ok.value.region, "auto");
  assert.equal(ok.value.bucketName, "my-bucket");

  const eu = normalizeConnectionInput({
    provider: "cloudflare_r2", endpoint: `https://${ACCOUNT}.eu.r2.cloudflarestorage.com/my-bucket`, bucketName: "my-bucket", accessKeyId: "a".repeat(32), secretAccessKey: "s",
  });
  assert.equal(eu.value.endpoint, `https://${ACCOUNT}.eu.r2.cloudflarestorage.com`);

  for (const endpoint of ["https://evil.com", "http://" + ACCOUNT + ".r2.cloudflarestorage.com", `https://${ACCOUNT}.r2.cloudflarestorage.com.evil.com`, "https://169.254.169.254"]) {
    const bad = normalizeConnectionInput({ provider: "cloudflare_r2", endpoint, bucketName: "my-bucket", accessKeyId: "a".repeat(32), secretAccessKey: "s" });
    assert.ok(bad.errors.endpoint, `should reject ${endpoint}`);
  }
});

test("S3: derives the regional endpoint and rejects mismatches or non-AWS hosts", () => {
  const base = { provider: "amazon_s3", bucketName: "photos", accessKeyId: "AKIAEXAMPLEEXAMPLE00", secretAccessKey: "s" };
  const ok = normalizeConnectionInput({ ...base, region: "EU-West-2" });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.value.endpoint, "https://s3.eu-west-2.amazonaws.com");
  assert.equal(ok.value.region, "eu-west-2");

  assert.ok(normalizeConnectionInput({ ...base, region: "" }).errors.region);
  assert.ok(normalizeConnectionInput({ ...base, region: "us-east-1", endpoint: "https://s3.us-west-2.amazonaws.com" }).errors.endpoint);
  assert.ok(normalizeConnectionInput({ ...base, region: "us-east-1", endpoint: "https://minio.internal:9000" }).errors.endpoint);
  assert.ok(normalizeConnectionInput({ ...base, region: "us-east-1", bucketName: "a..b" }).errors.bucketName);
});

test("B2: region comes from the endpoint; either one is enough", () => {
  const base = { provider: "backblaze_b2", bucketName: "Event-Photos", accessKeyId: "004a1b2c3d4e5f60000000001", secretAccessKey: "s" };
  const fromEndpoint = normalizeConnectionInput({ ...base, endpoint: "s3.us-west-004.backblazeb2.com" });
  assert.deepEqual(fromEndpoint.errors, {});
  assert.equal(fromEndpoint.value.region, "us-west-004");
  assert.equal(fromEndpoint.value.bucketName, "Event-Photos", "B2 names keep their case");

  const fromRegion = normalizeConnectionInput({ ...base, region: "eu-central-003" });
  assert.equal(fromRegion.value.endpoint, "https://s3.eu-central-003.backblazeb2.com");

  assert.ok(normalizeConnectionInput({ ...base, endpoint: "https://s3.us-west-004.backblazeb2.com", region: "us-east-005" }).errors.region);
  assert.ok(normalizeConnectionInput({ ...base, endpoint: "https://api.backblazeb2.com" }).errors.endpoint);
});

test("Supabase: project URL only, secret/service_role keys only", () => {
  const base = { provider: "supabase", endpoint: "https://abcdefghijklmnopqrst.supabase.co/storage/v1/s3", bucketName: "event_uploads" };
  const ok = normalizeConnectionInput({ ...base, secretAccessKey: "sb_secret_abc123" });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.value.endpoint, "https://abcdefghijklmnopqrst.supabase.co");
  assert.equal(ok.value.accessKeyId, null);
  assert.equal(ok.value.region, null);

  assert.deepEqual(normalizeConnectionInput({ ...base, secretAccessKey: jwt({ role: "service_role", ref: "abcdefghijklmnopqrst" }) }).errors, {});
  assert.match(normalizeConnectionInput({ ...base, secretAccessKey: jwt({ role: "anon" }) }).errors.secretAccessKey, /anon key/);
  assert.match(normalizeConnectionInput({ ...base, secretAccessKey: "sb_publishable_abc" }).errors.secretAccessKey, /publishable/);
  assert.match(
    normalizeConnectionInput({ ...base, secretAccessKey: jwt({ role: "service_role", ref: "zzzzzzzzzzzzzzzzzzzz" }) }).errors.secretAccessKey,
    /different Supabase project/
  );
  assert.ok(normalizeConnectionInput({ ...base, endpoint: "https://myapp.example.com", secretAccessKey: "sb_secret_x" }).errors.endpoint);
});

test("BYOS: DropTogether's own Supabase project can never be an organizer's storage", () => {
  const previous = process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://platformprojectref00.supabase.co";
  try {
    const own = normalizeConnectionInput({
      provider: "supabase", endpoint: "https://PlatformProjectRef00.supabase.co/storage/v1/s3", bucketName: "x", secretAccessKey: "sb_secret_x",
    });
    assert.match(own.errors.endpoint, /DropTogether's own project/);

    assert.throws(
      () => createStorageProvider({ provider: "supabase", endpoint: "https://platformprojectref00.supabase.co", bucketName: "x", secretAccessKey: "sb_secret_x" }),
      /DropTogether's own project/
    );

    const organizer = normalizeConnectionInput({
      provider: "supabase", endpoint: "https://organizerprojectref0.supabase.co", bucketName: "x", secretAccessKey: "sb_secret_x",
    });
    assert.deepEqual(organizer.errors, {});
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previous;
  }
});

test("secret is required when creating but optional when editing", () => {
  const input = { provider: "cloudflare_r2", endpoint: ACCOUNT, bucketName: "my-bucket", accessKeyId: "a".repeat(32), secretAccessKey: "" };
  assert.ok(!makeStorageConnectionSchema().safeParse(input).success);
  const edit = makeStorageConnectionSchema({ requireSecret: false }).safeParse(input);
  assert.ok(edit.success);
  assert.equal(edit.data.name, "Cloudflare R2");
});

test("schema accepts its own normalized output again (null for fields a provider doesn't use)", () => {
  const schema = makeStorageConnectionSchema();
  const first = schema.safeParse({
    provider: "supabase", endpoint: "https://organizerprojectref0.supabase.co", bucketName: "uploads", secretAccessKey: "sb_secret_abc",
  });
  assert.ok(first.success);
  assert.equal(first.data.accessKeyId, null);
  assert.equal(first.data.region, null);
  // The browser sends the normalized value to the API, which parses it a second time.
  const second = schema.safeParse(first.data);
  assert.ok(second.success, second.error?.issues?.[0]?.message);
  assert.deepEqual(second.data, first.data);
});

test("schema reports per-field errors for the form", () => {
  const res = makeStorageConnectionSchema().safeParse({ provider: "amazon_s3", region: "nowhere", bucketName: "", accessKeyId: "x", secretAccessKey: "" });
  assert.ok(!res.success);
  const paths = res.error.issues.map((i) => i.path[0]);
  for (const p of ["region", "bucketName", "accessKeyId", "secretAccessKey"]) assert.ok(paths.includes(p), `missing ${p}`);
});

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

test("S3-compatible errors map to friendly, secret-free messages", () => {
  assert.equal(describeStorageError({ name: "NoSuchBucket" }, "cloudflare_r2").code, "BUCKET_NOT_FOUND");
  assert.equal(describeStorageError({ name: "SignatureDoesNotMatch" }, "amazon_s3").code, "INVALID_SECRET");
  assert.equal(describeStorageError({ name: "InvalidAccessKeyId" }, "backblaze_b2").code, "INVALID_ACCESS_KEY");
  assert.equal(describeStorageError({ $metadata: { httpStatusCode: 403 } }, "cloudflare_r2").code, "ACCESS_DENIED");
  assert.equal(describeStorageError({ name: "PermanentRedirect" }, "amazon_s3").code, "WRONG_REGION");
  assert.equal(describeStorageError({ code: "ENOTFOUND" }, "cloudflare_r2").code, "ENDPOINT_NOT_FOUND");
  assert.match(describeStorageError({ name: "InvalidAccessKeyId" }, "backblaze_b2").message, /Backblaze B2/);
});

test("Supabase errors map to friendly messages", () => {
  assert.equal(describeStorageError({ message: "Bucket not found", status: 404 }, "supabase").code, "BUCKET_NOT_FOUND");
  assert.equal(describeStorageError({ message: "Invalid Compact JWS", status: 400 }, "supabase").code, "INVALID_SECRET");
  assert.equal(
    describeStorageError({ message: "fetch failed", originalError: { cause: { code: "ENOTFOUND" } } }, "supabase").code,
    "ENDPOINT_NOT_FOUND"
  );
});

test("event state: paused, archived and expired events are not active", () => {
  const future = new Date(Date.now() + 60_000).toISOString();
  const past = new Date(Date.now() - 60_000).toISOString();
  assert.equal(getEventState({ status: "active", expires_at: null }), "active");
  assert.equal(getEventState({ status: "active", expires_at: future }), "active");
  assert.equal(getEventState({ status: "active", expires_at: past }), "expired");
  assert.equal(getEventState({ status: "paused", expires_at: null }), "paused");
  assert.equal(getEventState({ status: "archived", expires_at: future }), "archived");
  assert.equal(getEventState(null), "missing");
});
