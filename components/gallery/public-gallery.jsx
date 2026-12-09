"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileImage,
  Film,
  ImageOff,
  Images,
  Loader2,
  Play,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/utils/client";
import { formatBytes } from "@/lib/validation/files";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "image", label: "Photos" },
  { id: "video", label: "Videos" },
];

/** Regular form POST so the browser streams the ZIP to disk natively (no memory use in the page). */
function submitZip(token, { ids, all }) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = `/api/gallery/${token}/zip`;
  form.style.display = "none";
  const input = document.createElement("input");
  input.name = all ? "all" : "fileIds";
  input.value = all ? "1" : ids.join(",");
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
  form.remove();
}

const fileUrl = (token, id) => `/api/gallery/${token}/files/${id}/download`;

export function PublicGallery({ token, gallery }) {
  const [filter, setFilter] = useState("all");
  const [files, setFiles] = useState([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [closed, setClosed] = useState("");
  const [allowDownloads, setAllowDownloads] = useState(gallery.allowDownloads);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [lightbox, setLightbox] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const lastRefresh = useRef(0);
  const sentinel = useRef(null);

  const query = useCallback(
    (offset) => {
      const params = new URLSearchParams({ offset: String(offset) });
      if (filter !== "all") params.set("type", filter);
      return apiFetch(`/api/gallery/${token}/files?${params}`);
    },
    [token, filter]
  );

  // A link that was paused, revoked or has expired mid-visit stops working immediately.
  const handleError = useCallback((e) => {
    if (e.code && /^GALLERY_(MISSING|REVOKED|PAUSED|EXPIRED)$/.test(e.code)) setClosed(e.message);
    return e;
  }, []);

  useEffect(() => {
    let cancelled = false;
    query(0)
      .then((data) => {
        if (cancelled) return;
        setFiles(data.files);
        setTotal(data.total);
        setNextOffset(data.nextOffset);
        setAllowDownloads(data.allowDownloads);
        setError("");
      })
      .catch((e) => {
        handleError(e);
        if (!cancelled) setError(e.message);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query, reloadKey, handleError]);

  const loadMore = useCallback(async () => {
    if (nextOffset == null || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await query(nextOffset);
      setFiles((f) => [...f, ...data.files.filter((n) => !f.some((o) => o.id === n.id))]);
      setNextOffset(data.nextOffset);
      setTotal(data.total);
    } catch (e) {
      handleError(e);
    } finally {
      setLoadingMore(false);
    }
  }, [nextOffset, loadingMore, query, handleError]);

  // Load the next page automatically as the visitor nears the end.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || nextOffset == null) return;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, nextOffset, files.length]);

  // Signed URLs are short-lived. Re-sign everything loaded so far (in place, no flicker).
  const refreshUrls = useCallback(async () => {
    if (Date.now() - lastRefresh.current < 30_000) return;
    lastRefresh.current = Date.now();
    try {
      const fresh = new Map();
      let offset = 0;
      for (let i = 0; i < 50; i++) {
        const data = await query(offset);
        data.files.forEach((f) => fresh.set(f.id, f.previewUrl));
        if (data.nextOffset == null || data.nextOffset >= files.length) break;
        offset = data.nextOffset;
      }
      setFiles((list) => list.map((f) => (fresh.has(f.id) ? { ...f, previewUrl: fresh.get(f.id) } : f)));
    } catch (e) {
      handleError(e);
    }
  }, [query, files.length, handleError]);

  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && refreshUrls(), 12 * 60 * 1000);
    return () => clearInterval(t);
  }, [refreshUrls]);

  function changeFilter(id) {
    if (id === filter) return;
    setSelected(new Set());
    setLoading(true);
    setFilter(id);
  }

  function toggle(id) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function exitSelect() {
    setSelectMode(false);
    setSelected(new Set());
  }

  const allLoadedSelected = files.length > 0 && files.every((f) => selected.has(f.id));
  const grandTotal = gallery.photos + gallery.videos;
  const stats = useMemo(
    () =>
      [
        gallery.photos > 0 && `${gallery.photos.toLocaleString()} ${gallery.photos === 1 ? "photo" : "photos"}`,
        gallery.videos > 0 && `${gallery.videos.toLocaleString()} ${gallery.videos === 1 ? "video" : "videos"}`,
      ].filter(Boolean),
    [gallery.photos, gallery.videos]
  );

  if (closed) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-950">This gallery isn&apos;t available</h1>
        <p className="mt-2 max-w-sm text-[15px] text-ink-500">{closed}</p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas">
      {/* Hero */}
      <header className="relative isolate overflow-hidden bg-ink-950 text-white">
        {gallery.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={gallery.coverUrl} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-60" />
        ) : (
          <div className="absolute inset-0 -z-10 bg-brand-800" />
        )}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950/85 via-ink-950/30 to-ink-950/10" />
        <div className="mx-auto flex min-h-[260px] max-w-7xl flex-col justify-end px-4 pt-16 pb-8 sm:min-h-[340px] sm:px-6 sm:pb-12">
          <p className="text-xs font-medium tracking-[0.18em] text-white/70 uppercase">Event gallery</p>
          <h1 className="mt-2 max-w-3xl text-4xl leading-[1.05] font-semibold tracking-tight break-words sm:text-6xl">{gallery.title}</h1>
          {gallery.description && (
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed whitespace-pre-line text-white/80 sm:text-base">{gallery.description}</p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/80">
            {stats.length > 0 && <span>{stats.join(" · ")}</span>}
            {gallery.expiresAt && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs backdrop-blur">
                <Clock className="size-3.5" aria-hidden="true" /> Available until {format(new Date(gallery.expiresAt), "PPP p")}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Toolbar */}
      <div className="sticky top-0 z-30 border-b border-line bg-white/85 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-2.5 sm:px-6">
          <div role="tablist" aria-label="Filter" className="flex rounded-xl bg-zinc-100 p-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => changeFilter(f.id)}
                className={cn(
                  "h-8 rounded-[10px] px-3 text-[13px] font-medium transition-colors",
                  filter === f.id ? "bg-white text-ink-950 shadow-soft" : "text-ink-500 hover:text-ink-950"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {files.length > 0 && allowDownloads && (
              <Button variant={selectMode ? "primary" : "secondary"} size="sm" onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}>
                {selectMode ? <X className="size-3.5" aria-hidden="true" /> : <CheckCircle2 className="size-3.5" aria-hidden="true" />}
                {selectMode ? "Done" : "Select"}
              </Button>
            )}
            {grandTotal > 0 && allowDownloads && (
              <Button variant="brand" size="sm" onClick={() => submitZip(token, { all: true })}>
                <Download className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Download all</span>
                <span className="sm:hidden">All</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Grid */}
      <main className="mx-auto max-w-7xl px-3 py-5 pb-32 sm:px-6 sm:py-8">
        {loading ? (
          <div className="columns-2 gap-3 md:columns-3 xl:columns-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className={cn("skeleton mb-3 w-full rounded-2xl", ["h-60", "h-44", "h-52", "h-72"][i % 4])} aria-hidden="true" />
            ))}
          </div>
        ) : error ? (
          <Empty icon={ImageOff} title="Couldn't load the gallery" body={error}>
            <Button variant="secondary" onClick={() => { setLoading(true); setReloadKey((k) => k + 1); }}>
              Try again
            </Button>
          </Empty>
        ) : files.length === 0 ? (
          <Empty
            icon={Images}
            title={filter === "all" ? "Nothing here yet" : `No ${filter === "image" ? "photos" : "videos"} yet`}
            body="New uploads show up here as soon as they're added. Check back soon."
          />
        ) : (
          <>
            <ul className="columns-2 gap-3 md:columns-3 xl:columns-4">
              {files.map((file, index) => (
                <Tile
                  key={file.id}
                  file={file}
                  token={token}
                  selectMode={selectMode}
                  selected={selected.has(file.id)}
                  priority={index < 6}
                  canDownload={allowDownloads}
                  onToggle={() => toggle(file.id)}
                  onOpen={() => setLightbox(index)}
                  onBroken={refreshUrls}
                />
              ))}
            </ul>
            <div ref={sentinel} className="flex h-16 items-center justify-center">
              {loadingMore && <Loader2 className="size-5 animate-spin text-ink-400" aria-label="Loading more" />}
              {!loadingMore && nextOffset != null && (
                <Button variant="secondary" onClick={loadMore}>
                  Load more
                </Button>
              )}
            </div>
            <p className="mt-2 text-center text-xs text-ink-400">
              {total.toLocaleString()} {total === 1 ? "file" : "files"}
            </p>
          </>
        )}
      </main>

      <footer className="border-t border-line bg-white px-4 py-6 text-center text-xs text-ink-400">
        Shared with DropTogether · Downloads are the original, unmodified files.
      </footer>

      {/* Selection bar */}
      {selectMode && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4">
          <div className="mx-auto flex max-w-xl animate-fade-up items-center gap-2 rounded-2xl border border-line bg-white/95 p-2 pl-4 shadow-lift backdrop-blur">
            <span className="text-sm font-medium text-ink-950">{selected.size ? `${selected.size} selected` : "Tap photos to select"}</span>
            <div className="ml-auto flex gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelected(allLoadedSelected ? new Set() : new Set(files.map((f) => f.id)))}
              >
                {allLoadedSelected ? "Clear" : "Select all"}
              </Button>
              <Button variant="brand" size="sm" disabled={!selected.size} onClick={() => submitZip(token, { ids: [...selected] })}>
                <Download className="size-3.5" aria-hidden="true" /> Download ZIP
              </Button>
            </div>
          </div>
        </div>
      )}

      {lightbox != null && files[lightbox] && (
        <Lightbox
          files={files}
          index={lightbox}
          token={token}
          canDownload={allowDownloads}
          onIndex={setLightbox}
          onClose={() => setLightbox(null)}
          onBroken={refreshUrls}
        />
      )}
    </div>
  );
}

function Empty({ icon: Icon, title, body, children }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center py-24 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl border border-line bg-white shadow-soft">
        <Icon className="size-6 text-brand-600" aria-hidden="true" />
      </div>
      <h2 className="mt-5 text-lg font-semibold text-ink-950">{title}</h2>
      <p className="mt-1.5 text-sm text-ink-500">{body}</p>
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

function Tile({ file, token, selectMode, selected, canDownload, priority, onToggle, onOpen, onBroken }) {
  // Videos only start downloading once they are near the viewport (a grid of 60 would otherwise
  // open 60 connections at once and starve the images).
  const [near, setNear] = useState(false);
  const holder = useRef(null);
  useEffect(() => {
    const el = holder.current;
    if (!el || file.kind !== "video") return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setNear(true), io.disconnect()), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [file.kind]);
  // Remember WHICH url failed: once a refresh swaps in a new signed URL, the media gets another chance.
  const [failedUrl, setFailedUrl] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const broken = failedUrl !== null && failedUrl === file.previewUrl;

  function fail() {
    setFailedUrl(file.previewUrl);
    onBroken?.();
  }

  return (
    <li ref={holder} className="group relative mb-3 break-inside-avoid">
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl bg-zinc-200 shadow-soft transition-all duration-300",
          selected ? "ring-4 ring-brand-500" : "ring-1 ring-black/5 hover:shadow-lift"
        )}
      >
        <button
          type="button"
          onClick={selectMode ? onToggle : onOpen}
          className="block w-full text-left focus-visible:outline-none"
          aria-label={`${selectMode ? "Select" : "Open"} ${file.name}`}
          aria-pressed={selectMode ? selected : undefined}
        >
          {broken || !file.previewUrl ? (
            <div className="flex aspect-square w-full flex-col items-center justify-center gap-2 px-3 text-center text-ink-400">
              {file.kind === "video" ? <Film className="size-7" aria-hidden="true" /> : <FileImage className="size-7" aria-hidden="true" />}
              <span className="text-xs">
                {file.mimeType.includes("heic") ? "HEIC preview isn't supported in this browser. Download to view." : "Preview unavailable"}
              </span>
            </div>
          ) : file.kind === "video" ? (
            <div className="relative aspect-video bg-ink-950">
              {near && (
              <video
                src={`${file.previewUrl}#t=0.1`}
                preload="metadata"
                muted
                playsInline
                className="size-full object-cover"
                onLoadedData={() => setLoaded(true)}
                onError={fail}
              />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/40 to-transparent">
                <span className="flex size-12 items-center justify-center rounded-full bg-white/90 shadow-lift backdrop-blur transition-transform group-hover:scale-110">
                  <Play className="ml-0.5 size-5 fill-ink-950 text-ink-950" aria-hidden="true" />
                </span>
              </span>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={file.previewUrl}
              alt={file.name}
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
              decoding="async"
              onLoad={() => setLoaded(true)}
              onError={fail}
              className={cn("block w-full transition-all duration-500", loaded ? "opacity-100" : "min-h-40 opacity-0")}
            />
          )}
        </button>

        {selectMode && (
          <span
            className={cn(
              "pointer-events-none absolute top-2.5 left-2.5 flex size-6 items-center justify-center rounded-full border-2 shadow-soft",
              selected ? "border-brand-600 bg-brand-600 text-white" : "border-white bg-black/20 text-transparent"
            )}
            aria-hidden="true"
          >
            <CheckCircle2 className="size-4" />
          </span>
        )}

        {canDownload && !selectMode && (
          <a
            href={fileUrl(token, file.id)}
            className="absolute top-2.5 right-2.5 flex size-8 items-center justify-center rounded-full bg-white/90 text-ink-900 opacity-100 shadow-soft backdrop-blur transition-opacity sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
            aria-label={`Download original ${file.name}`}
          >
            <Download className="size-4" aria-hidden="true" />
          </a>
        )}
      </div>
    </li>
  );
}

function Lightbox({ files, index, token, canDownload, onIndex, onClose, onBroken }) {
  const ref = useRef(null);
  const touch = useRef(null);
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

  function onTouchEnd(e) {
    if (!touch.current) return;
    const dx = e.changedTouches[0].clientX - touch.current.x;
    const dy = e.changedTouches[0].clientY - touch.current.y;
    touch.current = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && index < files.length - 1) onIndex(index + 1);
    if (dx > 0 && index > 0) onIndex(index - 1);
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={file.name}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent p-0 backdrop:bg-black/95"
    >
      <div className="flex h-full flex-col text-white">
        <div className="flex items-center gap-3 p-3 sm:p-4">
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{file.name}</div>
            <div className="text-xs text-white/60">
              {formatBytes(file.size)} · {format(new Date(file.createdAt), "PPp")} · {index + 1} of {files.length}
            </div>
          </div>
          {canDownload && (
            <a href={fileUrl(token, file.id)} className="flex h-9 items-center gap-2 rounded-lg bg-white/10 px-3 text-sm hover:bg-white/20">
              <Download className="size-4" aria-hidden="true" /> <span className="hidden sm:inline">Download original</span>
            </a>
          )}
          <button onClick={() => ref.current?.close()} className="flex size-9 items-center justify-center rounded-lg hover:bg-white/10" aria-label="Close">
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <div
          className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16"
          onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
          onTouchEnd={onTouchEnd}
        >
          {file.kind === "video" ? (
            <video key={file.id} src={file.previewUrl} controls autoPlay playsInline onError={onBroken} className="max-h-full max-w-full rounded-lg" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={file.id} src={file.previewUrl} alt={file.name} onError={onBroken} className="max-h-full max-w-full rounded-lg object-contain" />
          )}
          {index > 0 && (
            <button
              onClick={() => onIndex(index - 1)}
              className="absolute left-2 hidden size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:left-4 sm:flex"
              aria-label="Previous"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
          )}
          {index < files.length - 1 && (
            <button
              onClick={() => onIndex(index + 1)}
              className="absolute right-2 hidden size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 sm:right-4 sm:flex"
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
