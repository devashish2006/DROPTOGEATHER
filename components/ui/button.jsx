import Link from "next/link";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const variants = {
  primary:
    "bg-ink-950 text-white hover:bg-ink-700 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] disabled:bg-ink-400",
  brand: "bg-brand-600 text-white hover:bg-brand-700 shadow-[inset_0_1px_0_rgb(255_255_255/0.18)] disabled:bg-brand-300",
  secondary: "bg-white text-ink-900 border border-line hover:bg-canvas hover:border-zinc-300 shadow-soft",
  ghost: "text-ink-700 hover:bg-zinc-100 hover:text-ink-950",
  danger: "bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300",
  "danger-ghost": "text-red-600 hover:bg-red-50",
};

const sizes = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-lg",
  md: "h-10 px-4 text-sm gap-2 rounded-xl",
  lg: "h-12 px-5 text-[15px] gap-2 rounded-xl",
  icon: "h-9 w-9 rounded-lg",
};

export function buttonClasses({ variant = "primary", size = "md", className } = {}) {
  return cn(
    "inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-all duration-150 select-none",
    "active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100",
    variants[variant],
    sizes[size],
    className
  );
}

export function Button({ variant, size, className, loading, disabled, children, href, external, ...props }) {
  const classes = buttonClasses({ variant, size, className });
  const content = (
    <>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {children}
    </>
  );
  if (href) {
    if (external) {
      return (
        <a href={href} className={classes} target="_blank" rel="noopener noreferrer" {...props}>
          {content}
        </a>
      );
    }
    return (
      <Link href={href} className={classes} {...props}>
        {content}
      </Link>
    );
  }
  return (
    <button className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {content}
    </button>
  );
}
