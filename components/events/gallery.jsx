"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  FileImage,
  Film,
  ImageOff,
  Images,
  Play,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/utils/client";
import { formatBytes } from "@/lib/validation/files";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils/cn";

const FILTERS = [
  { id: "all", label: "All", icon: Images },
  { id: "image", label: "Photos", icon: FileImage },
  { id: "video", label: "Videos", icon: Film },
];

/** Submit a regular form POST so the browser streams the ZIP download natively. */
function submitZip(eventId, { ids, all }) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = `/api/events/${eventId}/zip`;
  form.style.display = "none";
  const input = document.createElement("input");
  input.name = all ? "all" : "fileIds";
  input.value = all ? "1" : ids.join(",");
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
  form.remove();
}

export function Gallery({ eventId, uploadUrl, onCountChange }) {
  const [filter, setFilter] = useState("all");
  const [files, setFiles] = useState([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightbox, setLightbox] = useState(null);

  const load = useCallback(
    async (offset = 0) => {
      const params = new URLSearchParams({ offset: String(offset) });
      if (filter !== "all") params.set("type", filter);
      return apiFetch(`/api/events/${eventId}/files?${params}`);
    },
    [eventId, filter]
  );

  const [reloadKey, setReloadKey] = useState(0);

  // Fetch the first page whenever the filter changes or a reload is requested.
  useEffect(() => {
    let cancelled = false;
    load(0)
      .then((data) => {
        if (cancelled) return;
        setFiles(data.files);
        setTotal(data.total);
        setNextOffset(data.nextOffset);
        setError("");
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [load, reloadKey]);

  const refresh = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  function changeFilter(id) {
    if (id === filter) return;
    setSelected(new Set());
    setLoading(true);
    setFilter(id);
  }

  // Signed preview URLs are short-lived: refresh the list periodically while open.
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible" && !selected.size) refresh();
    }, 50 * 60 * 1000);
    return () => clearInterval(t);
  }, [refresh, selected.size]);

  async function loadMore() {
    if (nextOffset == null) return;
    setLoadingMore(true);
    try {
      const data = await load(nextOffset);
      setFiles((f) => [...f, ...data.files.filter((n) => !f.some((o) => o.id === n.id))]);
      setNextOffset(data.nextOffset);
      setTotal(data.total);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoadingMore(false);
    }
  }

  function toggle(id) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  const allLoadedSelected = files.length > 0 && files.every((f) => selected.has(f.id));

  async function deleteSelected() {
    setDeleting(true);
    try {
      const ids = [...selected];
      const result = await apiFetch(`/api/events/${eventId}/files`, { method: "DELETE", body: { fileIds: ids } });
      const deletedIds = new Set(ids);
      if (result.failed) {
        toast.warning(`${result.deleted} deleted, ${result.failed} could not be removed from storage.`);
        refresh();
      } else {
        toast.success(`${result.deleted} ${result.deleted === 1 ? "file" : "files"} deleted from your bucket`);
        setFiles((f) => f.filter((x) => !deletedIds.has(x.id)));
        setTotal((t) => Math.max(0, t - result.deleted));
      }
      setSelected(new Set());
      setConfirmDelete(false);
      onCountChange?.();
    } catch (e) {
      toast.error("Delete failed", { description: e.message });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section aria-labelledby="gallery-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <h2 id="gallery-heading" className="text-lg font-semibold text-ink-950">
            Gallery
          </h2>
          {!loading && <span className="text-sm text-ink-500">{total.toLocaleString()} files</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Filter files" className="flex rounded-xl border border-line bg-white p-0.5 shadow-soft">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => changeFilter(f.id)}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] transition-colors",
                  filter === f.id ? "bg-ink-950 text-white" : "text-ink-500 hover:text-ink-950"
                )}
              >
                <f.icon className="size-3.5" aria-hidden="true" />
                {f.label}
              </button>
            ))}
          </div>
          {files.length > 0 && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelected(allLoadedSelected ? new Set() : new Set(files.map((f) => f.id)))}
              >
                {allLoadedSelected ? <CheckSquare className="size-3.5" aria-hidden="true" /> : <Square className="size-3.5" aria-hidden="true" />}
                {allLoadedSelected ? "Clear" : "Select all"}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => submitZip(eventId, { all: true })}>
                <Download className="size-3.5" aria-hidden="true" /> Download all
              </Button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="columns-2 gap-3 sm:columns-3 lg:columns-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className={cn("mb-3 w-full rounded-xl", i % 3 === 0 ? "h-56" : i % 3 === 1 ? "h-40" : "h-48")} />
          ))}
        </div>
      ) : error ? (
        <EmptyState
          icon={ImageOff}
          title="Couldn't load files"
          description={error}
          action={
            <Button variant="secondary" onClick={refresh}>
              Try again
            </Button>
          }
        />
      ) : files.length === 0 ? (
        <EmptyState
          icon={Images}
          title={filter === "all" ? "No uploads yet" : `No ${filter === "image" ? "photos" : "videos"} yet`}
          description="Share your upload link or QR code. Files appear here as soon as guests upload them."
          action={
            <Button variant="secondary" href={uploadUrl} external>
              Open the upload page
            </Button>
          }
        />
      ) : (
        <>
          <ul className="columns-2 gap-3 sm:columns-3 lg:columns-4">
            {files.map((file, index) => (
              <GalleryTile
                key={file.id}
                file={file}
                selected={selected.has(file.id)}
                selectionMode={selected.size > 0}
                onToggle={() => toggle(file.id)}
                onOpen={() => setLightbox(index)}
                eventId={eventId}
              />
            ))}
          </ul>
          {nextOffset != null && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={loadMore} loading={loadingMore}>
                Load more
              </Button>
            </div>
          )}
        </>
      )}

      {selected.size > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto flex w-full max-w-xl animate-fade-up items-center gap-2 rounded-2xl border border-line bg-white/95 p-2 pl-4 shadow-lift backdrop-blur">
          <span className="text-sm font-medium text-ink-950">{selected.size} selected</span>
          <div className="ml-auto flex gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())} aria-label="Clear selection">
              <X className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Clear</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => submitZip(eventId, { ids: [...selected] })}>
              <Download className="size-3.5" aria-hidden="true" /> ZIP
            </Button>
            <Button variant="danger" size="sm" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-3.5" aria-hidden="true" /> Delete
            </Button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${selected.size} ${selected.size === 1 ? "file" : "files"}?`}
        description="The files will be permanently deleted from your storage bucket and removed from this event. This can't be undone."
        confirmLabel="Delete permanently"
        loading={deleting}
        onConfirm={deleteSelected}
      />

      {lightbox != null && files[lightbox] && (
        <Lightbox
          files={files}
          index={lightbox}
          eventId={eventId}
          onIndex={setLightbox}
          onClose={() => setLightbox(null)}
        />
      )}
    </section>
  );
}

function GalleryTile({ file, selected, selectionMode, onToggle, onOpen, eventId }) {
  const [broken, setBroken] = useState(false);
  // Only start downloading a video once it is near the viewport.
  const [near, setNear] = useState(false);
  const holder = useRef(null);
  useEffect(() => {
    const el = holder.current;
    if (!el || file.kind !== "video") return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setNear(true), io.disconnect()), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [file.kind]);
  return (
    <li ref={holder} className="group relative mb-3 break-inside-avoid">
      <div
        className={cn(
          "relative overflow-hidden rounded-xl border bg-zinc-100 transition-all",
          selected ? "border-brand-500 ring-4 ring-brand-100" : "border-line"
        )}
      >
        <button
          type="button"
          onClick={selectionMode ? onToggle : onOpen}
          className="block w-full text-left focus-visible:outline-none"
          aria-label={`${selectionMode ? "Select" : "Open"} ${file.name}`}
        >
          {broken || !file.previewUrl ? (
            <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 text-ink-400">
              {file.kind === "video" ? <Film className="size-7" aria-hidden="true" /> : <FileImage className="size-7" aria-hidden="true" />}
              <span className="px-3 text-center text-xs">
                {file.mimeType.includes("heic") ? "HEIC preview not supported in this browser" : "Preview unavailable"}
              </span>
            </div>
          ) : file.kind === "video" ? (
            <div className="relative min-h-32 bg-ink-950">
              {near && (
              <video
                src={`${file.previewUrl}#t=0.1`}
                preload="metadata"
                muted
                playsInline
                className="block w-full"
                onError={() => setBroken(true)}
              />
              )}
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex size-10 items-center justify-center rounded-full bg-white/85 shadow-soft backdrop-blur">
                  <Play className="size-4 fill-ink-950 text-ink-950" aria-hidden="true" />
                </span>
              </span>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={file.previewUrl} alt={file.name} loading="lazy" className="block w-full" onError={() => setBroken(true)} />
          )}
        </button>

        <label
          className={cn(
            "absolute top-2 left-2 flex size-7 cursor-pointer items-center justify-center rounded-lg bg-white/90 shadow-soft backdrop-blur transition-opacity",
            selected || selectionMode ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
          )}
        >
          <input type="checkbox" checked={selected} onChange={onToggle} className="size-4 accent-brand-600" aria-label={`Select ${file.name}`} />
        </label>

        <a
          href={`/api/events/${eventId}/files/${file.id}/download`}
          className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-lg bg-white/90 text-ink-700 opacity-0 shadow-soft backdrop-blur transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
          aria-label={`Download ${file.name}`}
        >
          <Download className="size-3.5" aria-hidden="true" />
        </a>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-2.5 pt-8 opacity-0 transition-opacity group-hover:opacity-100">
          <div className="truncate text-xs font-medium text-white">{file.uploaderName || "Anonymous"}</div>
          <div className="text-[11px] text-white/75">
            {formatBytes(file.size)} · {formatDistanceToNow(new Date(file.createdAt), { addSuffix: true })}
          </div>
        </div>
      </div>
    </li>
  );
}

function Lightbox({ files, index, onIndex, onClose, eventId }) {
  const ref = useRef(null);
  const file = files[index];

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "ArrowRight" && index < files.length - 1) onIndex(index + 1);
      if (e.key === "ArrowLeft" && index > 0) onIndex(index - 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, files.length, onIndex]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={file.name}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-ink-950/90"
    >
      <div className="flex h-full flex-col text-white">
        <div className="flex items-center gap-3 p-3 sm:p-4">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{file.name}</div>
            <div className="text-xs text-white/60">
              {file.uploaderName || "Anonymous"} · {formatBytes(file.size)} · {format(new Date(file.createdAt), "PPp")}
            </div>
          </div>
          <a
            href={`/api/events/${eventId}/files/${file.id}/download`}
            className="flex h-9 items-center gap-2 rounded-lg bg-white/10 px-3 text-sm hover:bg-white/20"
          >
            <Download className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">Download</span>
          </a>
          <button onClick={() => ref.current?.close()} className="flex size-9 items-center justify-center rounded-lg hover:bg-white/10" aria-label="Close">
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16">
          {file.kind === "video" ? (
            <video key={file.id} src={file.previewUrl} controls autoPlay playsInline className="max-h-full max-w-full rounded-lg" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={file.id} src={file.previewUrl} alt={file.name} className="max-h-full max-w-full rounded-lg object-contain" />
          )}
          {index > 0 && (
            <button
              onClick={() => onIndex(index - 1)}
              className="absolute left-2 flex size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:left-4"
              aria-label="Previous"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
          )}
          {index < files.length - 1 && (
            <button
              onClick={() => onIndex(index + 1)}
              className="absolute right-2 flex size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:right-4"
              aria-label="Next"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
