"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Camera, CheckCircle2, CloudUpload, FileImage, Film, Loader2, Plus, RotateCw, X } from "lucide-react";
import { ACCEPT_ATTRIBUTE, formatBytes, resolveFileType } from "@/lib/validation/files";
import { apiFetch, putWithProgress } from "@/lib/utils/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { ProgressBar } from "@/components/ui/primitives";
import { cn } from "@/lib/utils/cn";

const CONCURRENCY = 4;
const BATCH = 20;
const NAME_KEY = "droptogether:uploader-name";

let localId = 0;
const nextId = () => `f${Date.now().toString(36)}${(localId++).toString(36)}`;

/** Codes after which retrying the same file can't succeed. */
const FINAL_CODES = new Set(["UNSUPPORTED_TYPE", "FILE_TOO_LARGE", "QUOTA_EXCEEDED", "EVENT_NOT_FOUND", "EVENT_PAUSED", "EVENT_ARCHIVED", "EVENT_EXPIRED"]);

export function Uploader({ slug, maxFileBytes }) {
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const [dragging, setDragging] = useState(false);
  const [closedMessage, setClosedMessage] = useState("");
  const itemsRef = useRef(items);
  const authorizingRef = useRef(false);
  const startedRef = useRef(new Set());
  const activeRef = useRef(0);
  const fileInput = useRef(null);
  const cameraInput = useRef(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(NAME_KEY);
      if (saved) setName(saved);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const update = useCallback((id, patch) => {
    setItems((list) => list.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  // Revoke preview object URLs on unmount.
  useEffect(
    () => () => {
      itemsRef.current.forEach((it) => it.previewUrl && URL.revokeObjectURL(it.previewUrl));
    },
    []
  );

  const busy = items.some((it) => ["queued", "authorizing", "ready", "uploading", "verifying"].includes(it.status));

  useEffect(() => {
    if (!busy) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [busy]);

  function addFiles(fileList) {
    if (closedMessage) return;
    const added = [];
    for (const file of Array.from(fileList || [])) {
      const type = resolveFileType(file.name, file.type);
      const base = {
        id: nextId(),
        file,
        name: file.name,
        size: file.size,
        kind: type?.kind || (file.type.startsWith("video/") ? "video" : "image"),
        progress: 0,
        previewUrl: type?.kind === "image" && !/heic|heif/.test(type.ext) ? URL.createObjectURL(file) : null,
      };
      if (!type) {
        added.push({ ...base, status: "error", final: true, error: "Unsupported file type. Use JPG, PNG, WEBP, HEIC, MP4 or MOV." });
      } else if (file.size === 0) {
        added.push({ ...base, status: "error", final: true, error: "This file is empty." });
      } else if (file.size > maxFileBytes) {
        added.push({ ...base, status: "error", final: true, error: `Too large. The limit is ${formatBytes(maxFileBytes)} per file.` });
      } else {
        added.push({ ...base, status: "queued" });
      }
    }
    if (added.length) setItems((list) => [...list, ...added]);
  }

  // Step 1: ask the server to authorize queued files in batches.
  const authorize = useCallback(async () => {
    if (authorizingRef.current) return;
    const queued = itemsRef.current.filter((it) => it.status === "queued").slice(0, BATCH);
    if (!queued.length) return;
    authorizingRef.current = true;
    setItems((list) => list.map((it) => (queued.some((q) => q.id === it.id) ? { ...it, status: "authorizing" } : it)));
    try {
      const { results } = await apiFetch("/api/uploads/init", {
        method: "POST",
        body: {
          slug,
          uploaderName: name.trim(),
          files: queued.map((q) => ({ name: q.name, size: q.size, type: q.file.type || "" })),
        },
      });
      const byIndex = new Map(results.map((r) => [r.index, r]));
      setItems((list) =>
        list.map((it) => {
          const qi = queued.findIndex((q) => q.id === it.id);
          if (qi === -1) return it;
          const r = byIndex.get(qi);
          if (!r) {
            // Batch stopped early because of an event-level error.
            const last = results[results.length - 1];
            return { ...it, status: "error", final: true, error: last?.error || "Upload not allowed" };
          }
          if (!r.ok) return { ...it, status: "error", final: FINAL_CODES.has(r.code), error: r.error };
          return { ...it, status: "ready", fileId: r.fileId, token: r.token, upload: r.upload };
        })
      );
      const eventError = results.find((r) => !r.ok && r.code?.startsWith("EVENT_"));
      if (eventError) setClosedMessage(eventError.error);
    } catch (e) {
      if (e.code?.startsWith?.("EVENT_")) setClosedMessage(e.message);
      setItems((list) =>
        list.map((it) =>
          queued.some((q) => q.id === it.id)
            ? { ...it, status: "error", final: FINAL_CODES.has(e.code), error: e.message }
            : it
        )
      );
    } finally {
      authorizingRef.current = false;
    }
  }, [name, slug]);

  // Steps 2-3: upload directly to the organizer's storage, then ask the server to verify and record it.
  const runUpload = useCallback(
    async (item) => {
      activeRef.current += 1;
      let slotHeld = true;
      // The network slot is only needed while bytes are in flight; free it as soon as they are
      // sent so the next file starts while this one is being verified.
      const releaseSlot = () => {
        if (!slotHeld) return;
        slotHeld = false;
        activeRef.current -= 1;
        setItems((l) => [...l]); // nudge the pump
      };
      update(item.id, { status: "uploading", progress: 0, error: null });
      let lastPaint = 0;
      let lastPct = 0;
      try {
        await putWithProgress(item.upload.url, item.file, item.upload.headers, (p) => {
          // Re-rendering the whole list on every progress event is the main UI cost: throttle it.
          const pct = p * 100;
          const now = performance.now();
          if (pct - lastPct < 1 && now - lastPaint < 150) return;
          lastPaint = now;
          lastPct = pct;
          update(item.id, { progress: pct });
        });
        update(item.id, { status: "verifying", progress: 100 });
        releaseSlot();
        await apiFetch("/api/uploads/complete", { method: "POST", body: { fileId: item.fileId, token: item.token } });
        update(item.id, { status: "done", file: null });
      } catch (e) {
        update(item.id, { status: "error", final: false, error: e.message || "Upload failed" });
      } finally {
        releaseSlot();
        startedRef.current.delete(item.id);
        setItems((l) => [...l]);
      }
    },
    [update]
  );

  useEffect(() => {
    if (items.some((it) => it.status === "queued")) authorize();
    const ready = items.filter((it) => it.status === "ready" && !startedRef.current.has(it.id));
    for (const item of ready) {
      if (activeRef.current >= CONCURRENCY) break; // runUpload increments synchronously
      startedRef.current.add(item.id);
      runUpload(item);
    }
  }, [items, authorize, runUpload]);

  function retry(id) {
    // Retrying re-authorizes from scratch (fresh signed URL and reservation).
    update(id, { status: "queued", progress: 0, error: null, fileId: null, token: null, upload: null });
  }

  function remove(id) {
    setItems((list) => {
      const it = list.find((x) => x.id === id);
      if (it?.previewUrl) URL.revokeObjectURL(it.previewUrl);
      return list.filter((x) => x.id !== id);
    });
  }

  function clearFinished() {
    setItems((list) => {
      list.filter((x) => x.status === "done").forEach((x) => x.previewUrl && URL.revokeObjectURL(x.previewUrl));
      return list.filter((x) => x.status !== "done");
    });
  }

  const summary = useMemo(() => {
    const done = items.filter((i) => i.status === "done").length;
    const failed = items.filter((i) => i.status === "error").length;
    const total = items.length;
    const bytes = items.reduce((s, i) => s + i.size, 0);
    const sent = items.reduce((s, i) => s + (i.status === "done" ? i.size : (i.size * (i.progress || 0)) / 100), 0);
    return { done, failed, total, overall: bytes ? (sent / bytes) * 100 : 0 };
  }, [items]);

  function onNameChange(v) {
    setName(v);
    try {
      localStorage.setItem(NAME_KEY, v);
    } catch {
      /* ignore */
    }
  }

  if (closedMessage && !items.length) {
    return <ClosedNotice message={closedMessage} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="uploader-name" className="text-sm font-medium text-ink-900">
          Your name <span className="font-normal text-ink-400">Optional</span>
        </label>
        <Input
          id="uploader-name"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          maxLength={80}
          autoComplete="name"
          placeholder="So the organizer knows who shared these"
        />
      </div>

      {closedMessage ? (
        <ClosedNotice message={closedMessage} />
      ) : (
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFiles(e.dataTransfer.files);
          }}
          className={cn(
            "relative flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-10 text-center transition-all sm:py-14",
            dragging ? "scale-[1.01] border-brand-500 bg-brand-50" : "border-zinc-300 bg-canvas hover:border-brand-300"
          )}
        >
          <div className="flex size-14 items-center justify-center rounded-2xl bg-white shadow-soft ring-1 ring-line">
            <CloudUpload className="size-6 text-brand-600" aria-hidden="true" />
          </div>
          <p className="mt-4 text-[17px] font-semibold text-ink-950">{dragging ? "Drop to upload" : "Add your photos & videos"}</p>
          <p className="mt-1 text-sm text-ink-500">
            <span className="hidden sm:inline">Drag &amp; drop, or choose files. </span>JPG, PNG, WEBP, HEIC, MP4, MOV · up to{" "}
            {formatBytes(maxFileBytes)} each
          </p>
          <div className="mt-6 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
            <Button size="lg" onClick={() => fileInput.current?.click()} className="w-full sm:w-auto">
              <Plus className="size-4" aria-hidden="true" /> Choose files
            </Button>
            <Button size="lg" variant="secondary" onClick={() => cameraInput.current?.click()} className="w-full sm:hidden">
              <Camera className="size-4" aria-hidden="true" /> Use camera
            </Button>
          </div>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept={ACCEPT_ATTRIBUTE}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={cameraInput}
            type="file"
            accept="image/*,video/*"
            capture="environment"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {items.length > 0 && (
        <div className="rounded-2xl border border-line bg-white shadow-soft">
          <div className="flex items-center gap-3 border-b border-line px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-ink-950" aria-live="polite">
                {busy
                  ? `Uploading ${summary.done} of ${summary.total - summary.failed}…`
                  : summary.failed
                    ? `${summary.done} uploaded · ${summary.failed} need attention`
                    : `${summary.done} ${summary.done === 1 ? "file" : "files"} uploaded`}
              </div>
              {busy && <ProgressBar value={summary.overall} className="mt-2" />}
            </div>
            {!busy && summary.done > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFinished}>
                Clear done
              </Button>
            )}
          </div>
          {!busy && summary.done > 0 && summary.failed === 0 && (
            <div className="flex items-center gap-3 border-b border-line bg-emerald-50/60 px-4 py-3 text-sm text-emerald-800">
              <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
              Thank you! Your files were delivered safely to the organizer. Add more anytime.
            </div>
          )}
          <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
            {items
              .slice()
              .reverse()
              .map((it) => (
                <UploadRow key={it.id} item={it} onRetry={() => retry(it.id)} onRemove={() => remove(it.id)} />
              ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function UploadRow({ item, onRetry, onRemove }) {
  const statusText = {
    queued: "Waiting…",
    authorizing: "Preparing…",
    ready: "Starting…",
    uploading: `${Math.round(item.progress)}%`,
    verifying: "Verifying…",
    done: "Uploaded",
    error: item.error,
  }[item.status];

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-100">
        {item.previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.previewUrl} alt="" className="size-full object-cover" />
        ) : item.kind === "video" ? (
          <Film className="size-5 text-ink-400" aria-hidden="true" />
        ) : (
          <FileImage className="size-5 text-ink-400" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="truncate text-sm font-medium text-ink-950">{item.name}</span>
          <span className="shrink-0 text-xs text-ink-400">{formatBytes(item.size)}</span>
        </div>
        {item.status === "uploading" || item.status === "verifying" ? (
          <ProgressBar value={item.progress} className="mt-2" />
        ) : null}
        <div
          className={cn(
            "mt-1 text-xs",
            item.status === "error" ? "text-red-600" : item.status === "done" ? "text-emerald-600" : "text-ink-500"
          )}
        >
          {statusText}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {item.status === "done" && <CheckCircle2 className="size-5 text-emerald-500" aria-label="Uploaded" />}
        {["authorizing", "verifying", "ready"].includes(item.status) && (
          <Loader2 className="size-4 animate-spin text-ink-400" aria-hidden="true" />
        )}
        {item.status === "error" && (
          <>
            {!item.final ? (
              <button
                onClick={onRetry}
                className="flex size-8 items-center justify-center rounded-lg text-ink-700 hover:bg-zinc-100"
                aria-label={`Retry ${item.name}`}
              >
                <RotateCw className="size-4" aria-hidden="true" />
              </button>
            ) : (
              <AlertCircle className="size-4 text-red-500" aria-hidden="true" />
            )}
            <button
              onClick={onRemove}
              className="flex size-8 items-center justify-center rounded-lg text-ink-500 hover:bg-zinc-100"
              aria-label={`Remove ${item.name}`}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </>
        )}
        {item.status === "queued" && (
          <button
            onClick={onRemove}
            className="flex size-8 items-center justify-center rounded-lg text-ink-500 hover:bg-zinc-100"
            aria-label={`Remove ${item.name}`}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </li>
  );
}

function ClosedNotice({ message }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-line bg-canvas px-6 py-12 text-center">
      <AlertCircle className="size-8 text-ink-400" aria-hidden="true" />
      <p className="mt-3 font-semibold text-ink-950">Uploads are closed</p>
      <p className="mt-1 max-w-sm text-sm text-ink-500">{message}</p>
    </div>
  );
}
