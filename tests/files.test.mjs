import { test } from "node:test";
import assert from "node:assert/strict";
import { formatBytes, getExtension, resolveFileType, sanitizeFilename, sniffMediaType } from "@/lib/validation/files";

const bytes = (...parts) => {
  const out = [];
  for (const p of parts) {
    if (typeof p === "string") for (const c of p) out.push(c.charCodeAt(0));
    else out.push(...p);
  }
  while (out.length < 32) out.push(0);
  return Uint8Array.from(out);
};

test("sniffs JPEG, PNG and WEBP signatures", () => {
  assert.equal(sniffMediaType(bytes([0xff, 0xd8, 0xff, 0xe0]))?.mime, "image/jpeg");
  assert.equal(sniffMediaType(bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a]))?.mime, "image/png");
  assert.equal(sniffMediaType(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))?.mime, "image/webp");
});

test("sniffs ISO-BMFF containers: MP4, MOV, HEIC", () => {
  assert.equal(sniffMediaType(bytes([0, 0, 0, 0x20], "ftypisom", [0, 0, 2, 0], "isomiso2avc1mp41"))?.mime, "video/mp4");
  assert.equal(sniffMediaType(bytes([0, 0, 0, 0x14], "ftypqt  ", [0, 0, 0, 0], "qt  "))?.mime, "video/quicktime");
  assert.equal(sniffMediaType(bytes([0, 0, 0, 0x18], "ftypheic", [0, 0, 0, 0], "mif1heic"))?.mime, "image/heic");
  assert.equal(sniffMediaType(bytes([0, 0, 0, 0x08], "wide"))?.mime, "video/quicktime");
});

test("rejects non-media content disguised with a media extension", () => {
  assert.equal(sniffMediaType(bytes("<html><script>alert(1)</script>")), null);
  assert.equal(sniffMediaType(bytes("%PDF-1.7")), null);
  assert.equal(sniffMediaType(bytes("MZ", [0x90, 0])), null); // Windows executable
  assert.equal(sniffMediaType(bytes([0, 0, 0, 0x18], "ftypM4A ", [0, 0, 0, 0], "M4A ")), null); // audio, not video
  assert.equal(sniffMediaType(new Uint8Array(4)), null);
});

test("resolves allowed types from extension, falls back to MIME", () => {
  assert.deepEqual(resolveFileType("IMG_0001.HEIC", ""), { ext: "heic", mime: "image/heic", kind: "image" });
  assert.equal(resolveFileType("clip.MOV", "video/quicktime").mime, "video/quicktime");
  assert.equal(resolveFileType("photo", "image/jpeg").mime, "image/jpeg");
  assert.equal(resolveFileType("evil.svg", "image/svg+xml"), null);
  assert.equal(resolveFileType("doc.pdf", "application/pdf"), null);
  assert.equal(resolveFileType("x.exe", ""), null);
});

test("sanitizes filenames (no paths or control chars)", () => {
  assert.equal(sanitizeFilename("../../etc/passwd"), "passwd");
  assert.equal(sanitizeFilename("C:\\Users\\me\\IMG 1.jpg"), "IMG 1.jpg");
  assert.equal(sanitizeFilename("bad\u0000name<>.png"), "badname.png");
  assert.equal(sanitizeFilename(""), "file");
  const long = sanitizeFilename(`${"a".repeat(400)}.jpg`);
  assert.ok(long.length <= 200 && long.endsWith(".jpg"));
});

test("helpers", () => {
  assert.equal(getExtension("a.b.JPEG"), "jpeg");
  assert.equal(getExtension("noext"), "");
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(100 * 1024 * 1024), "100 MB");
});
