import { cn } from "@/lib/utils/cn";

const fieldBase =
  "w-full rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink-900 placeholder:text-ink-400 shadow-[0_1px_1px_rgb(16_16_32/0.03)] transition-colors outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100 disabled:bg-canvas disabled:text-ink-500 aria-[invalid=true]:border-red-400 aria-[invalid=true]:focus:ring-red-100";

export function Input({ className, ...props }) {
  return <input className={cn(fieldBase, "h-11", className)} {...props} />;
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn(fieldBase, "min-h-24 resize-y py-2.5 leading-relaxed", className)} {...props} />;
}

export function Label({ className, ...props }) {
  return <label className={cn("text-sm font-medium text-ink-900", className)} {...props} />;
}

/** Label + control + hint/error, wired up with aria attributes. */
export function Field({ id, label, hint, error, optional, children, className }) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <Label htmlFor={id}>
          {label}
          {optional && <span className="ml-1.5 font-normal text-ink-400">Optional</span>}
        </Label>
      )}
      {typeof children === "function"
        ? children({ id, "aria-invalid": Boolean(error), "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined })
        : children}
      {hint && !error && (
        <p id={hintId} className="text-[13px] text-ink-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-[13px] text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
