"use client";

import { useState } from "react";
import { toast } from "sonner";
import { format, formatDistanceToNow } from "date-fns";
import { CalendarClock, Download, Globe, Link2Off, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/utils/client";
import { GALLERY_STATE_LABELS } from "@/lib/utils/gallery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Badge, Card } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SharePanel } from "./share-panel";
import { cn } from "@/lib/utils/cn";

const STATE_TONE = { active: "green", paused: "amber", expired: "red", revoked: "zinc", missing: "zinc" };

function toLocalInput(iso) {
  return iso ? format(new Date(iso), "yyyy-MM-dd'T'HH:mm") : "";
}

/** Accessible on/off switch. */
function Switch({ checked, onChange, disabled, label, description, id }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium text-ink-950">
          {label}
        </label>
        {description && <p className="mt-0.5 text-[13px] text-ink-500">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:ring-4 focus-visible:ring-brand-100 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
          checked ? "bg-emerald-500" : "bg-zinc-300"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform",
            checked && "translate-x-5"
          )}
        />
      </button>
    </div>
  );
}

/**
 * Owner controls for an event's public gallery link: create, enable/disable, expiry,
 * download permission, QR code, revoke and regenerate. Every change is saved to the
 * server immediately and takes effect on the visitors' next request.
 */
export function PublicSharing({ eventId, title, initialLink }) {
  const [link, setLink] = useState(initialLink);
  const [busy, setBusy] = useState("");
  const [expiry, setExpiry] = useState(toLocalInput(initialLink?.expiresAt));
  const [confirm, setConfirm] = useState(null); // "revoke" | "regenerate"
  const [minDate] = useState(() => format(new Date(Date.now() + 5 * 60 * 1000), "yyyy-MM-dd'T'HH:mm"));

  const base = `/api/events/${eventId}/sharing`;
  const live = link && link.state !== "revoked";

  function accept(next) {
    setLink(next);
    setExpiry(toLocalInput(next?.expiresAt));
  }

  async function run(key, fn, successMessage) {
    setBusy(key);
    try {
      const result = await fn();
      accept(result.link);
      if (successMessage) toast.success(successMessage);
      return true;
    } catch (e) {
      toast.error("Couldn't update sharing", { description: e.message });
      return false;
    } finally {
      setBusy("");
    }
  }

  const create = (regenerate = false) =>
    run("create", () => apiFetch(base, { method: "POST", body: { regenerate } }), regenerate ? "New link generated" : "Public gallery link created");
  const patch = (body, message) => run(Object.keys(body)[0], () => apiFetch(base, { method: "PATCH", body }), message);

  async function saveExpiry() {
    if (expiry && new Date(expiry).getTime() <= Date.now()) {
      toast.error("Choose a time in the future.");
      return;
    }
    await patch({ expiresAt: expiry ? new Date(expiry).toISOString() : null }, expiry ? "Expiry saved" : "Expiry removed");
  }

  async function onConfirm() {
    const action = confirm;
    const ok =
      action === "revoke"
        ? await run("revoke", () => apiFetch(base, { method: "DELETE" }), "Link revoked. Visitors can no longer open it.")
        : await create(true);
    if (ok) setConfirm(null);
  }

  const expiryChanged = toLocalInput(link?.expiresAt) !== expiry;

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-semibold text-ink-950">Public gallery</h2>
            {link && (
              <Badge tone={STATE_TONE[link.state]} dot>
                {GALLERY_STATE_LABELS[link.state]}
              </Badge>
            )}
          </div>
          <p className="mt-1 max-w-2xl text-sm text-ink-500">
            A separate link that lets anyone view this event&apos;s photos and videos, and download the originals, without an account.
            Files stay in your own storage; nothing is copied.
          </p>
        </div>
      </div>

      {!live ? (
        <div className="mt-5 flex flex-col items-start gap-4 rounded-xl border border-dashed border-zinc-300 bg-canvas/60 p-5 sm:flex-row sm:items-center">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-white shadow-soft">
            {link ? <Link2Off className="size-5 text-ink-400" aria-hidden="true" /> : <Globe className="size-5 text-brand-600" aria-hidden="true" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-medium text-ink-950">{link ? "The previous link was revoked" : "Not shared yet"}</div>
            <p className="mt-0.5 text-sm text-ink-500">
              {link
                ? `It stopped working ${formatDistanceToNow(new Date(link.revokedAt), { addSuffix: true })}. Generate a new link to share the gallery again.`
                : "Create a link to let guests and family browse and download everything that's been uploaded."}
            </p>
          </div>
          <Button onClick={() => create(false)} loading={busy === "create"}>
            <Globe className="size-4" aria-hidden="true" /> {link ? "Generate new link" : "Create gallery link"}
          </Button>
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          {link.state !== "active" && (
            <div
              role="status"
              className={cn(
                "rounded-xl border px-4 py-3 text-sm",
                link.state === "expired" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-800"
              )}
            >
              {link.state === "paused"
                ? "Sharing is switched off. Anyone opening the link sees a “paused” message. Switch it on to reopen the gallery."
                : "This link has expired and no longer opens. Set a later expiry (or remove it) to reopen the gallery."}
            </div>
          )}

          <div className={cn(link.state !== "active" && "opacity-70")}>
            <SharePanel
              url={link.url}
              title={title}
              label="Public gallery link"
              noun="Gallery link"
              openLabel="Open gallery"
              qrAlt={`QR code linking to the public gallery for ${title}`}
              qrCaption="Scan to view the photo gallery"
              qrFilename="gallery-qr"
              shareText={`See the photos & videos from ${title}`}
              inputId="gallery-url"
              note="Anyone with this link can view this event's gallery. Keep it private if you don't want strangers to see it."
            />
          </div>

          <div className="grid gap-6 border-t border-line pt-6 lg:grid-cols-2">
            <div className="flex flex-col gap-5">
              <Switch
                id="gallery-enabled"
                label="Sharing enabled"
                description="Turn off to pause the gallery without losing the link. Turn it back on any time."
                checked={link.isEnabled}
                disabled={busy === "isEnabled"}
                onChange={(v) => patch({ isEnabled: v }, v ? "Gallery is live" : "Gallery paused")}
              />
              <Switch
                id="gallery-downloads"
                label="Allow downloads"
                description="Visitors can download original files one by one or as a ZIP. Turn off for view-only."
                checked={link.allowDownloads}
                disabled={busy === "allowDownloads"}
                onChange={(v) => patch({ allowDownloads: v }, v ? "Downloads allowed" : "Downloads turned off")}
              />
              <div className="flex items-start gap-2.5 rounded-xl bg-canvas px-3.5 py-3 text-[13px] text-ink-500">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>
                  Visitors get short-lived signed links to individual files only. Your storage keys and bucket are never exposed, and
                  pausing, expiring or revoking takes effect on their next request.
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label htmlFor="gallery-expiry" className="text-sm font-medium text-ink-950">
                  Link expires <span className="ml-1 font-normal text-ink-400">Optional</span>
                </label>
                <p className="mt-0.5 text-[13px] text-ink-500">
                  {link.expiresAt
                    ? `${link.state === "expired" ? "Expired" : "Expires"} ${format(new Date(link.expiresAt), "PPP p")} (${formatDistanceToNow(new Date(link.expiresAt), { addSuffix: true })})`
                    : "No expiry: the link works until you pause or revoke it."}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input id="gallery-expiry" type="datetime-local" min={minDate} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={saveExpiry} loading={busy === "expiresAt"} disabled={!expiryChanged}>
                    <CalendarClock className="size-4" aria-hidden="true" /> Save
                  </Button>
                  {link.expiresAt && (
                    <Button variant="ghost" onClick={() => patch({ expiresAt: null }, "Expiry removed")} disabled={busy === "expiresAt"}>
                      Remove
                    </Button>
                  )}
                </div>
              </div>
              <p className="text-xs text-ink-400">Created {format(new Date(link.createdAt), "PPP")}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-line pt-5">
            <Button variant="secondary" size="sm" onClick={() => setConfirm("regenerate")}>
              <RefreshCw className="size-3.5" aria-hidden="true" /> Regenerate link
            </Button>
            <Button variant="danger-ghost" size="sm" onClick={() => setConfirm("revoke")}>
              <Trash2 className="size-3.5" aria-hidden="true" /> Revoke link
            </Button>
            <span className="flex items-center gap-1.5 text-xs text-ink-400">
              <Download className="size-3.5" aria-hidden="true" />
              {link.allowDownloads ? "Downloads on" : "View only"}
            </span>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm === "revoke" ? "Revoke the gallery link?" : "Generate a new link?"}
        description={
          confirm === "revoke"
            ? "The current link and its QR code stop working immediately for everyone. You can generate a new link afterwards. Your files are not touched."
            : "The current link and its QR code stop working immediately, and a brand-new link is created. Anyone you shared the old one with will need the new link."
        }
        confirmLabel={confirm === "revoke" ? "Revoke link" : "Generate new link"}
        loading={busy === "revoke" || busy === "create"}
        onConfirm={onConfirm}
      />
    </Card>
  );
}
