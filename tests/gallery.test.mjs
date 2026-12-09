import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GALLERY_ERROR_MESSAGES,
  GALLERY_TOKEN_PATTERN,
  getGalleryLinkState,
  publicGalleryUrl,
} from "@/lib/utils/gallery";
import { generateSlug } from "@/lib/security/ids";
import { galleryShareCreateSchema, galleryShareUpdateSchema } from "@/lib/validation/schemas";
import { uniqueName } from "@/lib/events/zip";

const future = new Date(Date.now() + 3_600_000).toISOString();
const past = new Date(Date.now() - 3_600_000).toISOString();

test("link state: revoked beats everything, then paused, then expired", () => {
  const base = { is_enabled: true, expires_at: null, revoked_at: null };
  assert.equal(getGalleryLinkState(base), "active");
  assert.equal(getGalleryLinkState({ ...base, expires_at: future }), "active");
  assert.equal(getGalleryLinkState({ ...base, expires_at: past }), "expired");
  assert.equal(getGalleryLinkState({ ...base, is_enabled: false }), "paused");
  assert.equal(getGalleryLinkState({ ...base, is_enabled: false, expires_at: past }), "paused");
  assert.equal(getGalleryLinkState({ ...base, revoked_at: past }), "revoked");
  assert.equal(getGalleryLinkState({ ...base, revoked_at: past, is_enabled: true, expires_at: future }), "revoked");
  assert.equal(getGalleryLinkState(null), "missing");
});

test("expiry is evaluated against the clock passed in (immediate effect, nothing cached)", () => {
  const link = { is_enabled: true, expires_at: "2026-12-10T10:00:00Z", revoked_at: null };
  assert.equal(getGalleryLinkState(link, new Date("2026-12-10T09:59:59Z")), "active");
  assert.equal(getGalleryLinkState(link, new Date("2026-12-10T10:00:00Z")), "expired");
});

test("gallery tokens: 32 random chars, unguessable, and the format is enforced", () => {
  const tokens = new Set(Array.from({ length: 500 }, () => generateSlug(32)));
  assert.equal(tokens.size, 500);
  for (const t of tokens) assert.match(t, GALLERY_TOKEN_PATTERN);
  for (const bad of ["", "short", "a".repeat(23), "a".repeat(65), "../../etc/passwd" + "a".repeat(20), "has space" + "a".repeat(20), "a".repeat(30) + "%00"]) {
    assert.ok(!GALLERY_TOKEN_PATTERN.test(bad), `should reject ${JSON.stringify(bad)}`);
  }
});

test("public url joins app url and token", () => {
  assert.equal(publicGalleryUrl("https://app.example.com/", "TOKEN"), "https://app.example.com/gallery/TOKEN");
});

test("visitor messages exist for every closed state and reveal nothing else", () => {
  for (const state of ["missing", "revoked", "paused", "expired", "downloads_disabled", "rate_limited"]) {
    assert.ok(GALLERY_ERROR_MESSAGES[state]);
  }
  assert.equal(GALLERY_ERROR_MESSAGES.missing === GALLERY_ERROR_MESSAGES.revoked, false);
});

test("create/update schemas validate expiry, flags and refuse empty updates", () => {
  assert.ok(galleryShareCreateSchema.safeParse({}).success);
  assert.ok(galleryShareCreateSchema.safeParse({ expiresAt: future, allowDownloads: false, regenerate: true }).success);
  assert.ok(!galleryShareCreateSchema.safeParse({ expiresAt: past }).success);
  assert.ok(!galleryShareCreateSchema.safeParse({ expiresAt: "not a date" }).success);

  assert.ok(!galleryShareUpdateSchema.safeParse({}).success);
  assert.ok(galleryShareUpdateSchema.safeParse({ isEnabled: false }).success);
  assert.ok(galleryShareUpdateSchema.safeParse({ expiresAt: null }).success, "null removes the expiry");
  assert.equal(galleryShareUpdateSchema.safeParse({ expiresAt: "" }).data.expiresAt, null);
  assert.ok(!galleryShareUpdateSchema.safeParse({ expiresAt: past }).success);
  assert.ok(!galleryShareUpdateSchema.safeParse({ isEnabled: "yes" }).success);
});

test("ZIP entries keep the original filename and never collide or escape the archive", () => {
  const used = new Set();
  assert.equal(uniqueName(used, "IMG_0001.HEIC"), "IMG_0001.HEIC");
  assert.equal(uniqueName(used, "IMG_0001.HEIC"), "IMG_0001 (2).HEIC");
  assert.equal(uniqueName(used, "img_0001.heic"), "img_0001 (3).heic");
  assert.equal(uniqueName(used, "../../evil.jpg"), ".._.._evil.jpg".replace(/^\.+/, ""));
  assert.ok(!uniqueName(new Set(), "a/b\c.mp4").includes("/"));
});
