"use client";

import Link from "next/link";
import { format } from "date-fns";
import { Check, ImageIcon, Link2, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { useShare } from "@/hooks/use-share";
import { formatBytes } from "@/lib/validation/files";
import { EVENT_STATE_LABELS } from "@/lib/utils/events";

const stateTone = { active: "green", paused: "amber", archived: "zinc", expired: "red" };

export function EventStatusBadge({ state }) {
  return (
    <Badge tone={stateTone[state] || "neutral"} dot>
      {state === "active" ? "Live" : EVENT_STATE_LABELS[state]}
    </Badge>
  );
}

const gradients = [
  "from-brand-200 via-fuchsia-100 to-amber-100",
  "from-sky-200 via-indigo-100 to-violet-100",
  "from-emerald-200 via-teal-100 to-sky-100",
  "from-amber-200 via-rose-100 to-pink-100",
];

function gradientFor(id) {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return gradients[h % gradients.length];
}

export function EventCard({ event }) {
  const { copy, share, copied } = useShare();
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift">
      <div className={`relative aspect-[16/9] overflow-hidden bg-gradient-to-br ${gradientFor(event.id)}`}>
        {event.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={event.coverUrl} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex size-full items-center justify-center">
            <ImageIcon className="size-8 text-ink-950/15" aria-hidden="true" />
          </div>
        )}
        <div className="absolute top-3 left-3">
          <EventStatusBadge state={event.state} />
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="truncate font-semibold text-ink-950">
          <Link href={`/dashboard/events/${event.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {event.title}
          </Link>
        </h3>
        <p className="mt-1 text-[13px] text-ink-500">
          {event.fileCount} {event.fileCount === 1 ? "upload" : "uploads"} · {formatBytes(event.totalBytes)} · Created{" "}
          {format(new Date(event.created_at), "MMM d, yyyy")}
        </p>
        <div className="relative z-10 mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => copy(event.uploadUrl)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[13px] text-ink-700 transition-colors hover:bg-canvas"
          >
            {copied ? <Check className="size-3.5 text-emerald-600" aria-hidden="true" /> : <Link2 className="size-3.5" aria-hidden="true" />}
            {copied ? "Copied" : "Copy link"}
          </button>
          <button
            type="button"
            onClick={() => share(event.uploadUrl, event.title)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[13px] text-ink-700 transition-colors hover:bg-canvas"
          >
            <Share2 className="size-3.5" aria-hidden="true" /> Share
          </button>
        </div>
      </div>
    </article>
  );
}
