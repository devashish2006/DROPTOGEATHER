"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { format } from "date-fns";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Database, ImagePlus, PartyPopper, Plus, X } from "lucide-react";
import { eventCreateSchema } from "@/lib/validation/schemas";
import { apiFetch } from "@/lib/utils/client";
import { uploadCover } from "@/lib/utils/cover";
import { COVER_EXTENSIONS, COVER_MAX_BYTES, getExtension } from "@/lib/validation/files";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Badge, Card } from "@/components/ui/primitives";
import { ProviderLogo } from "@/components/storage/provider-logo";
import { SharePanel } from "./share-panel";
import { cn } from "@/lib/utils/cn";

const STEPS = ["Event details", "Storage", "Review & create"];

export function CreateEventWizard({ connections = [] }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [cover, setCover] = useState(null);
  const [created, setCreated] = useState(null);
  const [creating, setCreating] = useState(false);
  const [minDate] = useState(() => format(new Date(Date.now() + 5 * 60 * 1000), "yyyy-MM-dd'T'HH:mm"));

  const {
    register,
    trigger,
    getValues,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(eventCreateSchema),
    defaultValues: { title: "", description: "", expiresAt: "", storageLimitGb: 10 },
    mode: "onTouched",
  });
  const values = useWatch({ control });

  const coverPreview = useMemo(() => (cover ? URL.createObjectURL(cover) : null), [cover]);
  useEffect(() => () => coverPreview && URL.revokeObjectURL(coverPreview), [coverPreview]);

  const usable = connections.filter((c) => c.isConnected);
  const [storageId, setStorageId] = useState(() => usable[0]?.id || null);
  // Falls back to the newest working connection (e.g. one added after "Refresh list").
  const selected = usable.find((c) => c.id === storageId) || usable[0] || null;
  const storageReady = Boolean(selected);

  async function next() {
    if (step === 0 && !(await trigger(["title", "description", "expiresAt", "storageLimitGb"]))) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function pickCover(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!COVER_EXTENSIONS.includes(getExtension(file.name))) return toast.error("Cover must be a JPG, PNG or WEBP image.");
    if (file.size > COVER_MAX_BYTES) return toast.error("Cover image must be 10 MB or smaller.");
    setCover(file);
  }

  async function create() {
    const values = getValues();
    setCreating(true);
    try {
      const payload = {
        ...values,
        expiresAt: values.expiresAt ? new Date(values.expiresAt).toISOString() : null,
        storageConnectionId: selected?.id,
      };
      const { event, uploadUrl } = await apiFetch("/api/events", { method: "POST", body: payload });
      if (cover) {
        try {
          await uploadCover(event.id, cover);
        } catch (e) {
          toast.warning("Event created, but the cover image failed to upload.", { description: e.message });
        }
      }
      setCreated({ ...event, uploadUrl });
      router.refresh();
    } catch (e) {
      toast.error("Could not create the event", { description: e.message });
    } finally {
      setCreating(false);
    }
  }

  if (created) {
    return (
      <Card className="mx-auto max-w-2xl animate-fade-up p-6 sm:p-10">
        <div className="text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-50">
            <PartyPopper className="size-7 text-emerald-600" aria-hidden="true" />
          </div>
          <h2 className="mt-5 text-2xl font-semibold tracking-tight text-ink-950">{created.title} is live</h2>
          <p className="mt-2 text-ink-500">
            Share the link or print the QR code. Uploads land in {selected ? `${selected.providerLabel} · ${selected.bucketName}` : "your bucket"}.
          </p>
        </div>
        <div className="mt-8 border-t border-line pt-8">
          <SharePanel url={created.uploadUrl} title={created.title} />
        </div>
        <div className="mt-8 flex justify-center">
          <Button href={`/dashboard/events/${created.id}`}>
            Go to event <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </Card>
    );
  }


  return (
    <div className="mx-auto grid max-w-4xl gap-6 lg:grid-cols-[200px_1fr]">
      <ol className="flex gap-2 lg:flex-col" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} className="flex-1 lg:flex-none">
            <div
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm",
                i === step ? "bg-white font-medium text-ink-950 shadow-soft ring-1 ring-line" : "text-ink-500"
              )}
            >
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  i < step ? "bg-emerald-500 text-white" : i === step ? "bg-ink-950 text-white" : "bg-zinc-200 text-ink-500"
                )}
              >
                {i < step ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              </span>
              <span className="hidden sm:inline">{label}</span>
            </div>
          </li>
        ))}
      </ol>

      <Card className="p-6 sm:p-8">
        {step === 0 && (
          <div className="flex animate-fade-up flex-col gap-5">
            <div>
              <h2 className="text-lg font-semibold text-ink-950">Tell guests what they&apos;re uploading to</h2>
              <p className="mt-1 text-sm text-ink-500">This is what people see when they open your link.</p>
            </div>
            <Field id="title" label="Event title" error={errors.title?.message}>
              {(a) => <Input placeholder="Priya & Arjun's Wedding" autoFocus {...a} {...register("title")} />}
            </Field>
            <Field id="description" label="Description" optional error={errors.description?.message}>
              {(a) => (
                <Textarea
                  rows={3}
                  placeholder="Share your favourite moments from the weekend! Photos and videos welcome."
                  {...a}
                  {...register("description")}
                />
              )}
            </Field>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink-900">
                Cover image <span className="ml-1 font-normal text-ink-400">Optional</span>
              </span>
              {coverPreview ? (
                <div className="relative overflow-hidden rounded-xl border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coverPreview} alt="Cover preview" className="aspect-[16/7] w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setCover(null)}
                    className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-white/90 text-ink-700 shadow-soft hover:bg-white"
                    aria-label="Remove cover image"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-canvas px-4 py-7 text-sm text-ink-500 transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-within:ring-4 focus-within:ring-brand-100">
                  <ImagePlus className="size-5 text-ink-400" aria-hidden="true" />
                  <span>
                    <span className="font-medium text-brand-600">Choose an image</span> · JPG, PNG or WEBP up to 10 MB
                  </span>
                  <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" onChange={pickCover} />
                </label>
              )}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="expiresAt" label="Close uploads on" optional hint="Leave empty to keep the link open." error={errors.expiresAt?.message}>
                {(a) => <Input type="datetime-local" min={minDate} {...a} {...register("expiresAt")} />}
              </Field>
              <Field id="storageLimitGb" label="Storage limit (GB)" hint="Uploads stop when the event reaches this size." error={errors.storageLimitGb?.message}>
                {(a) => <Input type="number" step="0.5" min="0.1" inputMode="decimal" {...a} {...register("storageLimitGb")} />}
              </Field>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="flex animate-fade-up flex-col gap-5">
            <div>
              <h2 className="text-lg font-semibold text-ink-950">Where uploads are stored</h2>
              <p className="mt-1 text-sm text-ink-500">
                Files go straight from guests&apos; devices to the bucket you pick. It can&apos;t be changed after the event is created.
              </p>
            </div>
            {usable.length > 0 ? (
              <fieldset className="flex flex-col gap-3">
                <legend className="sr-only">Storage connection</legend>
                {connections.map((c) => {
                  const disabled = !c.isConnected;
                  const checked = c.id === selected?.id;
                  return (
                    <label
                      key={c.id}
                      className={cn(
                        "flex items-center gap-4 rounded-xl border p-4 transition-colors focus-within:ring-4 focus-within:ring-brand-100",
                        disabled
                          ? "cursor-not-allowed border-line bg-canvas opacity-60"
                          : checked
                            ? "cursor-pointer border-brand-400 bg-brand-50/50"
                            : "cursor-pointer border-line hover:border-zinc-300 hover:bg-canvas"
                      )}
                    >
                      <input
                        type="radio"
                        name="storageConnection"
                        value={c.id}
                        checked={checked}
                        disabled={disabled}
                        onChange={() => setStorageId(c.id)}
                        className="sr-only"
                      />
                      <ProviderLogo provider={c.provider} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ink-950">{c.name}</span>
                          {disabled && (
                            <Badge tone="red" dot>
                              Needs attention
                            </Badge>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate font-mono text-[13px] text-ink-500">
                          {c.providerLabel} · {c.bucketName}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-full border",
                          checked ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300"
                        )}
                        aria-hidden="true"
                      >
                        {checked && <Check className="size-3" />}
                      </span>
                    </label>
                  );
                })}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button href="/dashboard/storage" variant="ghost" size="sm" target="_blank">
                    <Plus className="size-3.5" aria-hidden="true" /> Add another provider
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => router.refresh()}>
                    Refresh list
                  </Button>
                </div>
              </fieldset>
            ) : (
              <div className="flex flex-col items-start gap-4 rounded-xl border border-amber-200 bg-amber-50/60 p-5">
                <div className="flex items-start gap-3">
                  <Database className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
                  <div>
                    <div className="font-medium text-ink-950">
                      {connections.length ? "None of your storage connections are working" : "No storage connected yet"}
                    </div>
                    <p className="mt-0.5 text-sm text-ink-700">
                      Events need a working bucket: Supabase Storage, Cloudflare R2, Amazon S3 or Backblaze B2. Connect one, then come back.
                      Your event details stay filled in on this tab.
                    </p>
                  </div>
                </div>
                <Button href="/dashboard/storage" variant="secondary" target="_blank">
                  Open storage settings
                </Button>
                <Button variant="ghost" size="sm" onClick={() => router.refresh()}>
                  I&apos;ve connected it, check again
                </Button>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="flex animate-fade-up flex-col gap-5">
            <div>
              <h2 className="text-lg font-semibold text-ink-950">Review</h2>
              <p className="mt-1 text-sm text-ink-500">You can change any of this later from the event page.</p>
            </div>
            <dl className="divide-y divide-line rounded-xl border border-line">
              {[
                ["Title", values.title],
                ["Description", values.description || "None"],
                ["Cover", cover ? cover.name : "None"],
                ["Closes", values.expiresAt ? format(new Date(values.expiresAt), "PPP p") : "Never (until you pause it)"],
                ["Storage limit", `${values.storageLimitGb} GB`],
                ["Storage", selected ? `${selected.name} · ${selected.bucketName}` : "Not selected"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-4 px-4 py-3 text-sm">
                  <dt className="w-28 shrink-0 text-ink-500">{k}</dt>
                  <dd className="min-w-0 break-words text-ink-950">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="flex items-center gap-2 text-[13px] text-ink-500">
              <CheckCircle2 className="size-4 text-brand-600" aria-hidden="true" />A private, unguessable link and QR code are generated on create.
            </p>
          </div>
        )}

        <div className="mt-8 flex items-center justify-between border-t border-line pt-6">
          {step > 0 ? (
            <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={creating}>
              <ArrowLeft className="size-4" aria-hidden="true" /> Back
            </Button>
          ) : (
            <Link href="/dashboard/events" className="text-sm text-ink-500 hover:text-ink-950">
              Cancel
            </Link>
          )}
          {step < 2 ? (
            <Button onClick={next} disabled={step === 1 && !storageReady}>
              Continue <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button variant="brand" onClick={create} loading={creating} disabled={!storageReady}>
              Create event
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
