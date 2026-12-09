import "server-only";
import { Readable } from "node:stream";
import { once } from "node:events";
import { ZipArchive } from "archiver";
import { contentDisposition } from "@/lib/storage";

export const ZIP_MAX_FILES = 1000;

/** Collect the file ids from a regular form POST: `all=1` or `fileIds=uuid,uuid,...`. */
export async function parseZipForm(request) {
  let form;
  try {
    form = await request.formData();
  } catch {
    return null;
  }
  const all = form.get("all") === "1";
  const ids = String(form.get("fileIds") || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s));
  return { all, ids };
}

/**
 * Stream a ZIP of objects straight from storage to the browser.
 * Files are fetched one at a time and piped through the archive, so memory use stays
 * flat regardless of total size. Media is STORED (not recompressed), so every entry
 * contains the exact original bytes under the original filename.
 *
 * @param {{ request: Request, storage: import("@/lib/storage").StorageProvider,
 *           files: Array<{ object_key: string, original_filename: string }>, baseName: string }} opts
 */
export function streamZipResponse({ request, storage, files, baseName }) {
  const archive = new ZipArchive({ store: true });
  const usedNames = new Set();
  archive.on("warning", () => {});

  // Feed entries sequentially in the background while the response streams.
  (async () => {
    try {
      for (const file of files) {
        if (request.signal.aborted) break;
        const name = uniqueName(usedNames, file.original_filename);
        try {
          const body = await storage.getFileStream(file.object_key);
          archive.append(body, { name });
          await once(archive, "entry");
        } catch {
          // Missing/unreadable object: note it inside the ZIP instead of failing everything.
          archive.append(`Could not read "${file.original_filename}" from storage.\n`, { name: `${name}.error.txt` });
          await once(archive, "entry");
        }
      }
      await archive.finalize();
    } catch {
      archive.abort();
    }
  })();

  const zipName = `${slugify(baseName) || "droptogether"}-${new Date().toISOString().slice(0, 10)}.zip`;
  return new Response(Readable.toWeb(archive), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": contentDisposition("attachment", zipName),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Avoid duplicate names inside the archive: photo.jpg, photo (2).jpg, ... */
export function uniqueName(used, original) {
  const safe = String(original || "file").replace(/[\/]/g, "_").replace(/^\.+/, "") || "file";
  let candidate = safe;
  let n = 2;
  const dot = safe.lastIndexOf(".");
  const base = dot > 0 ? safe.slice(0, dot) : safe;
  const ext = dot > 0 ? safe.slice(dot) : "";
  while (used.has(candidate.toLowerCase())) candidate = `${base} (${n++})${ext}`;
  used.add(candidate.toLowerCase());
  return candidate;
}
