import { cn } from "@/lib/utils/cn";

export function Card({ className, ...props }) {
  return <div className={cn("rounded-2xl border border-line bg-white shadow-soft", className)} {...props} />;
}

const badgeTones = {
  neutral: "bg-zinc-100 text-ink-700",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/15",
  red: "bg-red-50 text-red-700 ring-red-600/15",
  brand: "bg-brand-50 text-brand-700 ring-brand-600/15",
  zinc: "bg-zinc-100 text-zinc-600 ring-zinc-500/15",
};

export function Badge({ tone = "neutral", dot, className, children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-transparent ring-inset",
        badgeTones[tone],
        className
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function Skeleton({ className }) {
  return <div className={cn("skeleton rounded-lg", className)} aria-hidden="true" />;
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-canvas/60 px-6 py-14 text-center",
        className
      )}
    >
      {Icon && (
        <div className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-line bg-white shadow-soft">
          <Icon className="size-5 text-brand-600" aria-hidden="true" />
        </div>
      )}
      <h3 className="text-base font-semibold text-ink-950">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ProgressBar({ value, className, tone = "brand" }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-zinc-100", className)}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-300 ease-out",
          tone === "green" ? "bg-emerald-500" : tone === "red" ? "bg-red-500" : "bg-brand-500"
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function Logo({ className, withText = true, tone = "light" }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={tone === "dark" ? "#ffffff14" : "#08080f"} />
        <path d="M16 7.5c3.6 4.3 6.5 8 6.5 11.4a6.5 6.5 0 0 1-13 0c0-3.4 2.9-7.1 6.5-11.4Z" fill={tone === "dark" ? "#a5acff" : "#7f83fa"} />
        <path d="M16 13.5c2 2.4 3.4 4.4 3.4 6.1a3.4 3.4 0 0 1-6.8 0c0-1.7 1.4-3.7 3.4-6.1Z" fill="#fff" />
      </svg>
      {withText && <span className={cn("text-[17px] font-semibold tracking-tight", tone === "dark" ? "text-white" : "text-ink-950")}>DropTogether</span>}
    </span>
  );
}

export function PageHeader({ title, description, actions, className }) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-950 sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 text-[15px] text-ink-500">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
