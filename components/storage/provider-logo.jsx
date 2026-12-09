import { cn } from "@/lib/utils/cn";

/** Simple marks in each provider's colours (not official artwork). */
const MARKS = {
  supabase: {
    bg: "bg-[#ecfdf5]",
    svg: <path d="M13.6 2.2 4.3 13.6c-.5.6 0 1.4.7 1.4h6.2l-.8 6.8c-.1.7.8 1.1 1.3.5l9.3-11.4c.5-.6 0-1.4-.7-1.4h-6.2l.8-6.8c.1-.7-.8-1.1-1.3-.5Z" fill="#3ECF8E" />,
  },
  cloudflare_r2: {
    bg: "bg-[#fff4eb]",
    svg: (
      <>
        <path d="M6.8 18.5h11.1a3.6 3.6 0 0 0 .5-7.2 5.6 5.6 0 0 0-10.7-1.6A4.4 4.4 0 0 0 6.8 18.5Z" fill="#F38020" />
        <path d="M16.6 18.5h1.3a3.6 3.6 0 0 0 .5-7.2 5.6 5.6 0 0 0-.4-1.5 5 5 0 0 1-1.4 8.7Z" fill="#FBAD41" />
      </>
    ),
  },
  amazon_s3: {
    bg: "bg-[#f1f8ec]",
    svg: (
      <>
        <path d="M4 6.2 5.9 18.6c.2 1.3 2.9 2.2 6.1 2.2s5.9-.9 6.1-2.2L20 6.2" fill="#569A31" />
        <ellipse cx="12" cy="6.2" rx="8" ry="2.4" fill="#8CC152" />
      </>
    ),
  },
  backblaze_b2: {
    bg: "bg-[#fdeeee]",
    svg: (
      <path
        d="M12.3 2.3c.8 3.3 5.2 5.7 5.2 10.6a5.5 5.5 0 0 1-11 0c0-2.3 1.2-3.9 2.5-5.2.2 1.9 1.1 3 2.2 3.6-.5-2.9-.2-6.1 1.1-9Z"
        fill="#E21E29"
      />
    ),
  },
};

export function ProviderLogo({ provider, size = "md", className }) {
  const mark = MARKS[provider];
  const box = { xs: "size-5 rounded-md", sm: "size-8 rounded-lg", md: "size-10 rounded-xl", lg: "size-12 rounded-2xl" }[size];
  const icon = { xs: "size-3.5", sm: "size-5", md: "size-6", lg: "size-7" }[size];
  return (
    <span className={cn("flex shrink-0 items-center justify-center ring-1 ring-black/5", box, mark?.bg || "bg-zinc-100", className)} aria-hidden="true">
      <svg viewBox="0 0 24 24" className={icon}>
        {mark?.svg}
      </svg>
    </span>
  );
}
