"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { CheckCircle2, Globe, KeyRound, Pencil, PlugZap, Plus, RefreshCw, Trash2, TriangleAlert, X, XCircle } from "lucide-react";
import { makeStorageConnectionSchema } from "@/lib/validation/schemas";
import { endpointHost, FIELD_COPY, PROVIDER_IDS, PROVIDERS } from "@/lib/storage/providers";
import { apiFetch } from "@/lib/utils/client";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Badge, Card } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ProviderLogo } from "@/components/storage/provider-logo";
import { CorsCard, SetupGuide } from "@/components/storage/provider-guides";

const STATUS = {
  connected: { tone: "green", label: "Connected" },
  error: { tone: "red", label: "Connection error" },
  pending: { tone: "amber", label: "Not tested" },
};

export function StorageSettings({ initialConnections, appUrl }) {
  const router = useRouter();
  const [connections, setConnections] = useState(initialConnections);
  // null | { mode: "create", provider } | { mode: "edit", connection }
  const [editor, setEditor] = useState(() => (initialConnections.length ? null : { mode: "create", provider: null }));
  const [removing, setRemoving] = useState(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  function upsert(connection) {
    setConnections((list) => {
      const exists = list.some((c) => c.id === connection.id);
      return exists ? list.map((c) => (c.id === connection.id ? { ...c, ...connection } : c)) : [connection, ...list];
    });
  }

  async function onRemove() {
    setRemoveBusy(true);
    try {
      await apiFetch(`/api/storage/${removing.id}`, { method: "DELETE" });
      setConnections((list) => list.filter((c) => c.id !== removing.id));
      toast.success(`${removing.name} disconnected`);
      setRemoving(null);
      router.refresh();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setRemoveBusy(false);
    }
  }

  const editorProvider = editor?.mode === "edit" ? editor.connection.provider : editor?.provider;

  return (
    <div className="flex flex-col gap-8">
      {connections.length > 0 && (
        <section aria-labelledby="connections-heading" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 id="connections-heading" className="text-lg font-semibold text-ink-950">
                Your connections
              </h2>
              <p className="mt-0.5 text-sm text-ink-500">Each event uses the connection chosen when it was created.</p>
            </div>
            {editor?.mode !== "create" && (
              <Button onClick={() => setEditor({ mode: "create", provider: null })}>
                <Plus className="size-4" aria-hidden="true" /> Add storage
              </Button>
            )}
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {connections.map((c) => (
              <ConnectionCard
                key={c.id}
                connection={c}
                editing={editor?.mode === "edit" && editor.connection.id === c.id}
                onChange={upsert}
                onEdit={() => setEditor({ mode: "edit", connection: c })}
                onRemove={() => setRemoving(c)}
              />
            ))}
          </div>
        </section>
      )}

      {editor && (
        <section aria-labelledby="editor-heading" className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          <div className="flex flex-col gap-6">
            <Card className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 id="editor-heading" className="font-semibold text-ink-950">
                    {editor.mode === "edit" ? `Edit ${editor.connection.name}` : connections.length ? "Add a storage connection" : "Connect your storage"}
                  </h2>
                  <p className="mt-1 text-sm text-ink-500">
                    {editor.mode === "edit"
                      ? "Rename it or replace its keys. New keys are tested before they're saved."
                      : "Pick where guests' photos and videos should be stored. You can add more than one and choose per event."}
                  </p>
                </div>
                {(connections.length > 0 || editor.mode === "edit") && (
                  <Button variant="ghost" size="icon" onClick={() => setEditor(null)} aria-label="Close">
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                )}
              </div>

              {editor.mode === "create" && (
                <ProviderPicker value={editor.provider} onChange={(provider) => setEditor({ mode: "create", provider })} />
              )}

              {editorProvider && (
                <ConnectionForm
                  key={editor.mode === "edit" ? editor.connection.id : editorProvider}
                  provider={editorProvider}
                  connection={editor.mode === "edit" ? editor.connection : null}
                  onSaved={(saved) => {
                    upsert(saved);
                    setEditor(null);
                    router.refresh();
                  }}
                  onCancel={connections.length || editor.mode === "edit" ? () => setEditor(null) : undefined}
                />
              )}
            </Card>
            {editorProvider && (
              <CorsCard
                provider={editorProvider}
                appUrl={appUrl}
                bucketName={editor.mode === "edit" ? editor.connection.bucketName : undefined}
              />
            )}
          </div>
          {editorProvider ? (
            <SetupGuide provider={editorProvider} bucketName={editor.mode === "edit" ? editor.connection.bucketName : undefined} />
          ) : (
            <WhyByos />
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`Disconnect ${removing?.name || "storage"}?`}
        description="The saved credentials are deleted from DropTogether. Files already in the bucket are not touched."
        confirmLabel="Disconnect"
        loading={removeBusy}
        onConfirm={onRemove}
      />
    </div>
  );
}

function ProviderPicker({ value, onChange }) {
  return (
    <fieldset className="mt-6">
      <legend className="text-sm font-medium text-ink-900">Storage provider</legend>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {PROVIDER_IDS.map((id) => {
          const p = PROVIDERS[id];
          const selected = value === id;
          return (
            <label
              key={id}
              className={cn(
                "relative flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors focus-within:ring-4 focus-within:ring-brand-100",
                selected ? "border-brand-400 bg-brand-50/50" : "border-line hover:border-zinc-300 hover:bg-canvas"
              )}
            >
              <input type="radio" name="provider" value={id} checked={selected} onChange={() => onChange(id)} className="sr-only" />
              <ProviderLogo provider={id} />
              <span className="min-w-0">
                <span className="block font-medium text-ink-950">{p.label}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink-500">{p.tagline}</span>
              </span>
              {selected && <CheckCircle2 className="absolute top-3 right-3 size-4 text-brand-600" aria-hidden="true" />}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function ConnectionForm({ provider, connection, onSaved, onCancel }) {
  const info = PROVIDERS[provider];
  const copy = FIELD_COPY[provider];
  const isEdit = Boolean(connection);
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(makeStorageConnectionSchema({ requireSecret: !isEdit })),
    defaultValues: {
      provider,
      name: connection?.name || "",
      endpoint: connection?.endpoint || "",
      region: provider === "cloudflare_r2" ? "auto" : connection?.region || "",
      bucketName: connection?.bucketName || "",
      accessKeyId: connection?.accessKeyId || "",
      secretAccessKey: "",
    },
  });
  const values = useWatch({ control });

  async function onTest() {
    if (!(await trigger())) return;
    setTesting(true);
    setTestResult(null);
    try {
      const body = { ...getValues(), ...(isEdit ? { connectionId: connection.id } : {}) };
      const result = await apiFetch("/api/storage/test", { method: "POST", body });
      setTestResult(result.ok ? { ok: true, message: result.message } : { ok: false, message: result.error });
    } catch (e) {
      setTestResult({ ok: false, message: e.message });
    } finally {
      setTesting(false);
    }
  }

  async function onSave(parsed) {
    setTestResult(null);
    try {
      const body = parsed;
      const result = isEdit
        ? await apiFetch(`/api/storage/${connection.id}`, { method: "PATCH", body })
        : await apiFetch("/api/storage", { method: "POST", body });
      toast.success(isEdit ? "Connection updated" : `${info.label} connected`, {
        description: result.message || "Your secret key is encrypted at rest.",
      });
      onSaved(result.connection);
    } catch (e) {
      setTestResult({ ok: false, message: e.message });
      toast.error("Couldn't save the connection", { description: e.message });
    }
  }

  const textField = (name, { mono = true, type = "text", optional } = {}) => (
    <Field
      key={name}
      id={`${provider}-${name}`}
      label={copy[name].label}
      hint={copy[name].hint}
      optional={optional}
      error={errors[name]?.message}
    >
      {(a) => (
        <Input
          type={type}
          className={mono ? "font-mono text-sm" : undefined}
          autoComplete={type === "password" ? "new-password" : "off"}
          spellCheck={false}
          placeholder={copy[name].placeholder}
          {...a}
          {...register(name)}
        />
      )}
    </Field>
  );

  const secretCopy = copy.secretAccessKey;

  return (
    <form onSubmit={handleSubmit(onSave)} className="mt-6 flex flex-col gap-4 border-t border-line pt-6" noValidate>
      <div className="flex items-center gap-3">
        <ProviderLogo provider={provider} size="sm" />
        <span className="font-medium text-ink-950">{info.label}</span>
      </div>

      <Field id={`${provider}-name`} label="Connection name" optional hint="Helps you tell connections apart." error={errors.name?.message}>
        {(a) => <Input placeholder={`e.g. ${info.label} – weddings`} maxLength={60} {...a} {...register("name")} />}
      </Field>

      {info.fields.map((name) => {
        if (name === "secretAccessKey") {
          return (
            <Field
              key={name}
              id={`${provider}-${name}`}
              label={secretCopy.label}
              hint={isEdit ? "Leave blank to keep the saved key (only while the key ID / project is unchanged)." : secretCopy.hint}
              error={errors.secretAccessKey?.message}
            >
              {(a) => (
                <Input
                  type="password"
                  className="font-mono text-sm"
                  autoComplete="new-password"
                  spellCheck={false}
                  placeholder={isEdit ? "•••••••••••••••• (saved)" : secretCopy.placeholder}
                  {...a}
                  {...register("secretAccessKey")}
                />
              )}
            </Field>
          );
        }
        if (name === "region" && provider === "cloudflare_r2") {
          return (
            <Field key={name} id={`${provider}-region`} label={copy.region.label} hint={copy.region.hint}>
              {(a) => <Input className="font-mono text-sm" value="auto" readOnly disabled {...a} />}
            </Field>
          );
        }
        const optional = (name === "endpoint" && provider === "amazon_s3") || (name === "region" && provider === "backblaze_b2");
        return textField(name, { optional });
      })}

      {provider === "amazon_s3" && !values.endpoint && values.region && (
        <p className="-mt-2 flex items-center gap-1.5 text-[13px] text-ink-500">
          <Globe className="size-3.5" aria-hidden="true" /> Will use <code className="font-mono">https://s3.{values.region.trim().toLowerCase()}.amazonaws.com</code>
        </p>
      )}

      {testResult && (
        <div
          role="status"
          className={cn(
            "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm",
            testResult.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"
          )}
        >
          {testResult.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
          {testResult.message}
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting || testing}>
            Cancel
          </Button>
        )}
        <Button type="button" variant="secondary" onClick={onTest} loading={testing} disabled={isSubmitting}>
          <PlugZap className="size-4" aria-hidden="true" /> Test connection
        </Button>
        <Button type="submit" loading={isSubmitting} disabled={testing}>
          {isEdit ? "Save & verify" : "Connect"}
        </Button>
      </div>
      <p className="text-[13px] text-ink-500">
        <KeyRound className="mr-1 inline size-3.5 align-[-2px]" aria-hidden="true" />
        We test read, write and delete access before saving. Secrets are encrypted with AES-256-GCM and never shown again.
      </p>
    </form>
  );
}

function ConnectionCard({ connection, editing, onChange, onEdit, onRemove }) {
  const [testing, setTesting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState(null);
  const status = STATUS[connection.status] || STATUS.pending;
  const inUse = connection.eventCount > 0;

  async function retest() {
    setTesting(true);
    setNote(null);
    try {
      const result = await apiFetch("/api/storage/test", { method: "POST", body: { connectionId: connection.id } });
      onChange({
        ...connection,
        status: result.ok ? "connected" : "error",
        isConnected: result.ok,
        lastError: result.ok ? null : result.error,
        lastVerifiedAt: result.ok ? new Date().toISOString() : connection.lastVerifiedAt,
      });
      setNote(result.ok ? { ok: true, message: result.message } : { ok: false, message: result.error });
    } catch (e) {
      setNote({ ok: false, message: e.message });
    } finally {
      setTesting(false);
    }
  }

  /** Real browser PUT to the bucket: the only way to prove CORS is configured for this site. */
  async function checkBrowserUpload() {
    setChecking(true);
    setNote(null);
    let key = null;
    try {
      const start = await apiFetch(`/api/storage/${connection.id}/browser-check`, { method: "POST", body: { phase: "start" } });
      key = start.key;
      let res;
      try {
        res = await fetch(start.upload.url, {
          method: "PUT",
          headers: start.upload.headers,
          body: new Blob(["DropTogether browser upload check"], { type: "text/plain" }),
        });
      } catch {
        throw new Error(
          PROVIDERS[connection.provider]?.corsMode === "none"
            ? "Your browser couldn't reach the storage endpoint. Check your network and try again."
            : `The browser upload was blocked. Add the CORS policy for ${window.location.origin} to this bucket, then check again.`
        );
      }
      if (!res.ok) throw new Error(`The bucket rejected the browser upload (HTTP ${res.status}).`);
      const finish = await apiFetch(`/api/storage/${connection.id}/browser-check`, { method: "POST", body: { phase: "finish", key } });
      key = null;
      setNote(
        finish.ok
          ? { ok: true, message: "Browser uploads work. Guests can upload straight to this bucket." }
          : { ok: false, message: "The upload reported success but the file didn't appear in the bucket." }
      );
    } catch (e) {
      setNote({ ok: false, message: e.message });
    } finally {
      if (key) apiFetch(`/api/storage/${connection.id}/browser-check`, { method: "POST", body: { phase: "finish", key } }).catch(() => {});
      setChecking(false);
    }
  }

  return (
    <Card className={cn("flex flex-col gap-4 p-5", editing && "ring-2 ring-brand-300")}>
      <div className="flex items-start gap-4">
        <ProviderLogo provider={connection.provider} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate font-semibold text-ink-950">{connection.name}</h3>
            <Badge tone={status.tone} dot>
              {status.label}
            </Badge>
          </div>
          <p className="mt-0.5 text-[13px] text-ink-500">{connection.providerLabel}</p>
          <dl className="mt-2 grid gap-x-4 gap-y-1 font-mono text-[12.5px] text-ink-700 sm:grid-cols-[auto_1fr]">
            <dt className="font-sans text-ink-400">Bucket</dt>
            <dd className="truncate">{connection.bucketName}</dd>
            <dt className="font-sans text-ink-400">Endpoint</dt>
            <dd className="truncate">{endpointHost(connection.endpoint)}</dd>
            {connection.region && connection.region !== "auto" && (
              <>
                <dt className="font-sans text-ink-400">Region</dt>
                <dd>{connection.region}</dd>
              </>
            )}
            {connection.accessKeyIdMasked && (
              <>
                <dt className="font-sans text-ink-400">Key</dt>
                <dd>{connection.accessKeyIdMasked}</dd>
              </>
            )}
          </dl>
          <p className="mt-2 text-xs text-ink-400">
            {inUse ? `Used by ${connection.eventCount} event${connection.eventCount === 1 ? "" : "s"}` : "Not used by any event yet"}
            {connection.lastVerifiedAt && ` · verified ${formatDistanceToNow(new Date(connection.lastVerifiedAt), { addSuffix: true })}`}
          </p>
          {connection.status === "error" && connection.lastError && !note && (
            <p className="mt-2 flex items-start gap-1.5 text-sm text-red-700">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {connection.lastError}
            </p>
          )}
        </div>
      </div>

      {note && (
        <div
          role="status"
          className={cn(
            "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm",
            note.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700"
          )}
        >
          {note.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
          {note.message}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <Button variant="secondary" size="sm" onClick={retest} loading={testing} disabled={checking}>
          {!testing && <RefreshCw className="size-3.5" aria-hidden="true" />} Test connection
        </Button>
        <Button variant="secondary" size="sm" onClick={checkBrowserUpload} loading={checking} disabled={testing}>
          {!checking && <Globe className="size-3.5" aria-hidden="true" />} Check browser uploads
        </Button>
        <Button variant="ghost" size="sm" onClick={onEdit}>
          <Pencil className="size-3.5" aria-hidden="true" /> Edit
        </Button>
        <Button
          variant="danger-ghost"
          size="sm"
          className="ml-auto"
          onClick={onRemove}
          disabled={inUse}
          title={inUse ? "Events store files in this bucket. Delete them first, or just pick another connection for new events." : undefined}
        >
          <Trash2 className="size-3.5" aria-hidden="true" /> Disconnect
        </Button>
      </div>
    </Card>
  );
}

function WhyByos() {
  const points = [
    ["Your bucket, your bill", "Files are written straight from guests' browsers into storage you own. DropTogether never stores them."],
    ["Mix and match", "Connect several buckets, even on different providers, and choose one per event. Existing events keep their storage."],
    ["Locked down", "Secrets are encrypted server-side and never reach a browser. Guests only get signed links for one new file at a time."],
  ];
  return (
    <Card className="h-fit p-6 lg:sticky lg:top-8">
      <h2 className="font-semibold text-ink-950">Bring your own storage</h2>
      <ul className="mt-4 flex flex-col gap-4">
        {points.map(([title, body]) => (
          <li key={title} className="text-sm leading-relaxed text-ink-500">
            <div className="font-medium text-ink-950">{title}</div>
            {body}
          </li>
        ))}
      </ul>
    </Card>
  );
}
