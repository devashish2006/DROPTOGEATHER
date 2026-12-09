"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";
import { ArrowLeft, CalendarClock, HardDrive, ImagePlus, Images, Pause, Pencil, Play, Trash2, Video, X } from "lucide-react";
import { ProviderLogo } from "@/components/storage/provider-logo";
import { apiFetch } from "@/lib/utils/client";
import { uploadCover } from "@/lib/utils/cover";
import { formatBytes, COVER_EXTENSIONS, COVER_MAX_BYTES, getExtension } from "@/lib/validation/files";
import { bytesToGb } from "@/lib/validation/schemas";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Card, ProgressBar } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EventStatusBadge } from "./event-card";
import { SharePanel } from "./share-panel";
import { PublicSharing } from "./public-sharing";
import { Gallery } from "./gallery";

export function EventDetail({ initialEvent, initialGalleryLink = null }) {
  const router = useRouter();
  const [event, setEvent] = useState(initialEvent);
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [forceDelete, setForceDelete] = useState(false);

  async function reload() {
    try {
      const { event: fresh } = await apiFetch(`/api/events/${event.id}`);
      setEvent(fresh);
    } catch {
      /* keep current view */
    }
  }

  async function setStatus(status) {
    setBusy(true);
    try {
      const { event: updated } = await apiFetch(`/api/events/${event.id}`, { method: "PATCH", body: { status } });
      setEvent(updated);
      toast.success(status === "active" ? "Uploads resumed" : status === "paused" ? "Uploads paused" : "Event archived");
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    setDeleting(true);
    try {
      const result = await apiFetch(`/api/events/${event.id}${forceDelete ? "?force=true" : ""}`, { method: "DELETE" });
      if (result.storageWarning) toast.warning("Event deleted", { description: result.storageWarning });
      else toast.success("Event and all its files deleted");
      router.replace("/dashboard/events");
      router.refresh();
    } catch (e) {
      if (e.code === "STORAGE_CLEANUP_FAILED") {
        setForceDelete(true);
        toast.error("Couldn't remove files from your bucket", { description: e.message });
      } else {
        toast.error(e.message);
      }
    } finally {
      setDeleting(false);
    }
  }

  const usedPct = event.max_storage_bytes ? (event.totalBytes / event.max_storage_bytes) * 100 : 0;
  const stats = [
    { label: "Photos", value: event.imageCount, icon: Images },
    { label: "Videos", value: event.videoCount, icon: Video },
    {
      label: "Storage",
      value: formatBytes(event.totalBytes),
      sub: `of ${formatBytes(event.max_storage_bytes)}`,
      icon: HardDrive,
      progress: usedPct,
    },
    {
      label: event.state === "expired" ? "Closed" : "Closes",
      value: event.expires_at ? format(new Date(event.expires_at), "MMM d") : "Never",
      sub: event.expires_at ? formatDistanceToNow(new Date(event.expires_at), { addSuffix: true }) : "Open until paused",
      icon: CalendarClock,
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/dashboard/events" className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-950">
          <ArrowLeft className="size-4" aria-hidden="true" /> Events
        </Link>
        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            {event.coverUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={event.coverUrl} alt="" className="hidden size-16 shrink-0 rounded-2xl border border-line object-cover sm:block" />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight break-words text-ink-950 sm:text-[28px]">{event.title}</h1>
                <EventStatusBadge state={event.state} />
              </div>
              {event.description && <p className="mt-1.5 max-w-2xl text-[15px] text-ink-500">{event.description}</p>}
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-400">
                <span>Created {format(new Date(event.created_at), "PPP")}</span>
                {event.storage && (
                  <Link href="/dashboard/storage" className="inline-flex items-center gap-1.5 hover:text-ink-700">
                    <span aria-hidden="true">·</span>
                    <ProviderLogo provider={event.storage.provider} size="xs" />
                    {event.storage.providerLabel} · <span className="font-mono">{event.storage.bucketName}</span>
                  </Link>
                )}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {event.status === "active" ? (
              <Button variant="secondary" size="sm" onClick={() => setStatus("paused")} loading={busy}>
                <Pause className="size-3.5" aria-hidden="true" /> Pause uploads
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => setStatus("active")} loading={busy}>
                <Play className="size-3.5" aria-hidden="true" /> {event.status === "archived" ? "Unarchive" : "Resume uploads"}
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="size-3.5" aria-hidden="true" /> Edit
            </Button>
            <Button variant="danger-ghost" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="size-3.5" aria-hidden="true" /> Delete
            </Button>
          </div>
        </div>
      </div>

      {event.state === "expired" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This event&apos;s upload window has ended. Guests can no longer upload. Change the closing date under <b>Edit</b> to reopen it.
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4 sm:p-5">
            <div className="flex items-center justify-between text-sm text-ink-500">
              {s.label}
              <s.icon className="size-4 text-ink-400" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-semibold tracking-tight text-ink-950">{s.value}</div>
            {s.sub && <div className="mt-0.5 text-xs text-ink-400">{s.sub}</div>}
            {s.progress != null && <ProgressBar value={s.progress} className="mt-3" tone={s.progress > 90 ? "red" : "brand"} />}
          </Card>
        ))}
      </div>

      <Card className="p-5 sm:p-6">
        <h2 className="mb-5 text-lg font-semibold text-ink-950">Share with guests</h2>
        <SharePanel url={event.uploadUrl} title={event.title} />
      </Card>

      <PublicSharing eventId={event.id} title={event.title} initialLink={initialGalleryLink} />

      <Gallery eventId={event.id} uploadUrl={event.uploadUrl} onCountChange={reload} />

      {editOpen && (
        <EditEventDialog
          event={event}
          onClose={() => setEditOpen(false)}
          onSaved={(updated) => {
            setEvent(updated);
            setEditOpen(false);
            router.refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={(o) => {
          setDeleteOpen(o);
          if (!o) setForceDelete(false);
        }}
        title={forceDelete ? "Delete event anyway?" : `Delete "${event.title}"?`}
        description={
          forceDelete
            ? "We couldn't remove some files from your bucket (it may no longer exist). Deleting anyway removes the event from DropTogether, but leftover files may remain in the bucket under this event's folder."
            : `This permanently deletes the event, its upload link, and all ${event.fileCount} uploaded files from your ${event.storage?.providerLabel || "storage"} bucket. This can't be undone.`
        }
        confirmLabel={forceDelete ? "Delete anyway" : "Delete event and files"}
        loading={deleting}
        onConfirm={onDelete}
      />
    </div>
  );
}

function toLocalInput(iso) {
  if (!iso) return "";
  return format(new Date(iso), "yyyy-MM-dd'T'HH:mm");
}

function EditEventDialog({ event, onClose, onSaved }) {
  const ref = useRef(null);
  const [title, setTitle] = useState(event.title);
  const [description, setDescription] = useState(event.description || "");
  const [expiresAt, setExpiresAt] = useState(toLocalInput(event.expires_at));
  const [limit, setLimit] = useState(String(bytesToGb(event.max_storage_bytes)));
  const [saving, setSaving] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverUrl, setCoverUrl] = useState(event.coverUrl);
  const [error, setError] = useState("");

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function save(e) {
    e.preventDefault();
    setError("");
    if (title.trim().length < 2) return setError("Title must be at least 2 characters.");
    const gb = Number(limit);
    if (!Number.isFinite(gb) || gb < 0.1) return setError("Storage limit must be at least 0.1 GB.");
    setSaving(true);
    try {
      const { event: updated } = await apiFetch(`/api/events/${event.id}`, {
        method: "PATCH",
        body: {
          title,
          description,
          storageLimitGb: gb,
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
        },
      });
      toast.success("Event updated");
      onSaved(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function changeCover(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!COVER_EXTENSIONS.includes(getExtension(file.name))) return toast.error("Cover must be a JPG, PNG or WEBP image.");
    if (file.size > COVER_MAX_BYTES) return toast.error("Cover image must be 10 MB or smaller.");
    setCoverBusy(true);
    try {
      setCoverUrl(await uploadCover(event.id, file));
      toast.success("Cover updated");
    } catch (err) {
      toast.error("Cover upload failed", { description: err.message });
    } finally {
      setCoverBusy(false);
    }
  }

  async function removeCover() {
    setCoverBusy(true);
    try {
      await apiFetch(`/api/events/${event.id}/cover`, { method: "DELETE" });
      setCoverUrl(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCoverBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="edit-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-line bg-white p-0 text-ink-900 shadow-lift"
    >
      <form onSubmit={save}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="edit-title" className="font-semibold text-ink-950">
            Edit event
          </h2>
          <button type="button" onClick={() => ref.current?.close()} className="rounded-lg p-1.5 text-ink-500 hover:bg-zinc-100" aria-label="Close">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div className="flex max-h-[70dvh] flex-col gap-4 overflow-y-auto px-6 py-5">
          {error && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}
          <Field id="edit-title-input" label="Title">
            {(a) => <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} {...a} />}
          </Field>
          <Field id="edit-description" label="Description" optional>
            {(a) => <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={3} {...a} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="edit-expires" label="Close uploads on" optional hint="Empty = never">
              {(a) => <Input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} {...a} />}
            </Field>
            <Field id="edit-limit" label="Storage limit (GB)">
              {(a) => <Input type="number" step="0.5" min="0.1" value={limit} onChange={(e) => setLimit(e.target.value)} {...a} />}
            </Field>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink-900">Cover image</span>
            <div className="flex items-center gap-3">
              {coverUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={coverUrl} alt="Current cover" className="size-14 rounded-xl border border-line object-cover" />
              ) : (
                <div className="flex size-14 items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-canvas">
                  <ImagePlus className="size-5 text-ink-400" aria-hidden="true" />
                </div>
              )}
              <label className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-line px-3 text-[13px] font-medium hover:bg-canvas focus-within:ring-4 focus-within:ring-brand-100">
                {coverBusy ? "Uploading…" : coverUrl ? "Replace" : "Upload"}
                <input type="file" accept=".jpg,.jpeg,.png,.webp" className="sr-only" onChange={changeCover} disabled={coverBusy} />
              </label>
              {coverUrl && (
                <Button type="button" variant="danger-ghost" size="sm" onClick={removeCover} disabled={coverBusy}>
                  Remove
                </Button>
              )}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2 rounded-b-2xl border-t border-line bg-canvas px-6 py-4">
          <Button type="button" variant="secondary" onClick={() => ref.current?.close()}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save changes
          </Button>
        </div>
      </form>
    </dialog>
  );
}
