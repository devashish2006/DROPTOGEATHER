"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "./button";

/**
 * Accessible confirmation dialog built on the native <dialog> element
 * (focus trapping, Escape to close and inert background come for free).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  loading = false,
  onConfirm,
  children,
}) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={() => onOpenChange?.(false)}
      onCancel={(e) => {
        if (loading) e.preventDefault();
      }}
      aria-labelledby="confirm-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-white p-0 text-ink-900 shadow-lift"
    >
      <div className="p-6">
        <div className="flex gap-4">
          {tone === "danger" && (
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-50">
              <AlertTriangle className="size-5 text-red-600" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <h2 id="confirm-title" className="text-base font-semibold text-ink-950">
              {title}
            </h2>
            {description && <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{description}</p>}
            {children}
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2 rounded-b-2xl border-t border-line bg-canvas px-6 py-4">
        <Button variant="secondary" onClick={() => onOpenChange?.(false)} disabled={loading}>
          {cancelLabel}
        </Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
