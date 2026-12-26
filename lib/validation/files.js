/**
 * File type rules shared by client and server.
 * The server never trusts the browser's MIME type: the type is derived from the
 * extension when authorizing, then confirmed from the object's real bytes
 * ("magic numbers") after the upload lands in R2.
 */

export const DEFAULT_MAX_FILE_MB = 5 * 1024;

export const FILE_TYPES = {
  jpg: { mime: "image/jpeg", kind: "image" },
  jpeg: { mime: "image/jpeg", kind: "image" },
  png: { mime: "image/png", kind: "image" },
  webp: { mime: "image/webp", kind: "image" },
  heic: { mime: "image/heic", kind: "image" },
  heif: { mime: "image/heif", kind: "image" },
  mp4: { mime: "video/mp4", kind: "video" },
  m4v: { mime: "video/mp4", kind: "video" },
  mov: { mime: "video/quicktime", kind: "video" },
};

export const ALLOWED_MIME_TYPES = [...new Set(Object.values(FILE_TYPES).map((t) => t.mime))];

/** Value for <input accept>: includes extensions because many browsers report HEIC as "". */
export const ACCEPT_ATTRIBUTE = [
  ...ALLOWED_MIME_TYPES,
  ...Object.keys(FILE_TYPES).map((ext) => `.${ext}`),
].join(",");

export const COVER_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];
export const COVER_MAX_BYTES = 10 * 1024 * 1024;

export function getExtension(filename) {
  const match = /\.([A-Za-z0-9]{1,8})$/.exec(String(filename || ""));
  return match ? match[1].toLowerCase() : "";
}

/** Resolve an allowed file type from filename (primary) and browser MIME (fallback). */
export function resolveFileType(filename, browserMime) {
  const ext = getExtension(filename);
  if (FILE_TYPES[ext]) return { ext, ...FILE_TYPES[ext] };
  const byMime = Object.entries(FILE_TYPES).find(([, t]) => t.mime === browserMime);
  if (byMime) return { ext: byMime[0], ...byMime[1] };
  return null;
}

export function getMaxFileBytes() {
  const mb = Number(process.env.MAX_UPLOAD_MB || process.env.NEXT_PUBLIC_MAX_UPLOAD_MB || DEFAULT_MAX_FILE_MB);
  const safe = Number.isFinite(mb) && mb > 0 ? Math.min(mb, 5 * 1024) : DEFAULT_MAX_FILE_MB;
  return Math.floor(safe * 1024 * 1024);
}

/** Strip path components and control characters; keep a readable display name. */
export function sanitizeFilename(name) {
  const base = String(name || "file")
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
    .trim();
  const cleaned = base.length ? base : "file";
  if (cleaned.length <= 200) return cleaned;
  const ext = getExtension(cleaned);
  return `${cleaned.slice(0, 190)}${ext ? `.${ext}` : ""}`;
}

const ftypBrands = {
  heic: ["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "msf1", "heif"],
  mov: ["qt  "],
  mp4: ["isom", "iso2", "iso3", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "dash", "m4v ", "mmp4", "msnv", "3gp4", "3gp5", "3gp6", "3g2a", "f4v ", "xavc", "MSNV"],
};

/**
 * Detect the real media type from the first bytes of a file.
 * @param {Uint8Array} bytes  at least the first 32 bytes
 * @returns {{ mime: string, kind: 'image'|'video' } | null}
 */
export function sniffMediaType(bytes) {
  if (!bytes || bytes.length < 12) return null;
  const b = bytes;
  const ascii = (start, end) => String.fromCharCode(...b.slice(start, end));

  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", kind: "image" };
  if (b[0] === 0x89 && ascii(1, 4) === "PNG" && b[4] === 0x0d && b[5] === 0x0a) return { mime: "image/png", kind: "image" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { mime: "image/webp", kind: "image" };

  // ISO base media (MP4 / MOV / HEIC): [size][ftyp][major brand]
  if (ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    const compatible = [];
    const boxSize = (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3];
    for (let i = 16; i + 4 <= Math.min(boxSize, b.length); i += 4) compatible.push(ascii(i, i + 4));
    const brands = [brand, ...compatible];
    if (ftypBrands.heic.includes(brand)) return { mime: "image/heic", kind: "image" };
    if (ftypBrands.mov.includes(brand)) return { mime: "video/quicktime", kind: "video" };
    if (ftypBrands.mp4.includes(brand) || brands.some((x) => ftypBrands.mp4.includes(x))) {
      return { mime: "video/mp4", kind: "video" };
    }
    if (brands.some((x) => ftypBrands.heic.includes(x))) return { mime: "image/heic", kind: "image" };
    if (brands.includes("qt  ")) return { mime: "video/quicktime", kind: "video" };
    return null;
  }

  // Older QuickTime files may start with other atoms.
  const atom = ascii(4, 8);
  if (["moov", "mdat", "wide", "free", "skip", "pnot"].includes(atom)) return { mime: "video/quicktime", kind: "video" };

  return null;
}

export function formatBytes(bytes, decimals = 1) {
  const n = Number(bytes) || 0;
  if (n === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
  const value = n / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : decimals).replace(/\.0+$/, "")} ${units[i]}`;
}
