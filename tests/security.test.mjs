import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  decryptSecret,
  encryptSecret,
  hashIdentifier,
  parseEncryptionKey,
  signUploadToken,
  verifyUploadToken,
} from "@/lib/security/encryption";
import { eventPrefix, generateObjectKey, generateSlug } from "@/lib/security/ids";

const KEY = crypto.randomBytes(32).toString("base64");
const OTHER_KEY = crypto.randomBytes(32).toString("base64");

test("AES-256-GCM round trip", () => {
  const secret = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6abcd";
  const ct = encryptSecret(secret, "user-1", KEY);
  assert.match(ct, /^v1:[\w-]+:[\w-]+:[\w-]+$/);
  assert.ok(!ct.includes(secret), "ciphertext must not contain the plaintext");
  assert.equal(decryptSecret(ct, "user-1", KEY), secret);
});

test("encryption is randomized (unique IV per call)", () => {
  assert.notEqual(encryptSecret("same", "u", KEY), encryptSecret("same", "u", KEY));
});

test("ciphertext is bound to its owner (AAD)", () => {
  const ct = encryptSecret("secret", "user-1", KEY);
  assert.throws(() => decryptSecret(ct, "user-2", KEY));
});

test("wrong key fails to decrypt", () => {
  const ct = encryptSecret("secret", "user-1", KEY);
  assert.throws(() => decryptSecret(ct, "user-1", OTHER_KEY));
});

test("tampered ciphertext is rejected", () => {
  const ct = encryptSecret("secret-value", "user-1", KEY);
  const parts = ct.split(":");
  const data = Buffer.from(parts[3], "base64url");
  data[0] ^= 0xff;
  parts[3] = data.toString("base64url");
  assert.throws(() => decryptSecret(parts.join(":"), "user-1", KEY));
});

test("encryption key parsing accepts base64 and hex, rejects wrong sizes", () => {
  assert.equal(parseEncryptionKey(KEY).length, 32);
  assert.equal(parseEncryptionKey(crypto.randomBytes(32).toString("hex")).length, 32);
  assert.throws(() => parseEncryptionKey("too-short"));
  assert.throws(() => parseEncryptionKey(""));
  assert.throws(() => parseEncryptionKey(crypto.randomBytes(16).toString("base64")));
});

test("upload tokens verify only for their file id and key", () => {
  const id = crypto.randomUUID();
  const token = signUploadToken(id, KEY);
  assert.equal(verifyUploadToken(id, token, KEY), true);
  assert.equal(verifyUploadToken(crypto.randomUUID(), token, KEY), false);
  assert.equal(verifyUploadToken(id, token, OTHER_KEY), false);
  assert.equal(verifyUploadToken(id, "", KEY), false);
  assert.equal(verifyUploadToken(id, `${token}x`, KEY), false);
});

test("IP hashing is stable and does not reveal the IP", () => {
  const h = hashIdentifier("203.0.113.7", KEY);
  assert.equal(h, hashIdentifier("203.0.113.7", KEY));
  assert.notEqual(h, hashIdentifier("203.0.113.8", KEY));
  assert.ok(!h.includes("203"));
});

test("slugs are random, unbiased-alphabet, and unique", () => {
  const seen = new Set();
  for (let i = 0; i < 5000; i++) {
    const s = generateSlug();
    assert.match(s, /^[A-HJ-NP-Za-km-z2-9]{14}$/);
    seen.add(s);
  }
  assert.equal(seen.size, 5000);
});

test("object keys are random and never contain user filenames", () => {
  const eventId = crypto.randomUUID();
  const a = generateObjectKey(eventId, "jpg");
  const b = generateObjectKey(eventId, "jpg");
  assert.notEqual(a, b);
  assert.ok(a.startsWith(eventPrefix(eventId)));
  assert.match(a, /^events\/[0-9a-f-]{36}\/uploads\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.jpg$/);
});
