import Link from "next/link";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { CalendarClock, LockKeyhole } from "lucide-react";
import { getPublicEventBySlug } from "@/lib/events/server";
import { getMaxFileBytes } from "@/lib/validation/files";
import { EVENT_STATE_LABELS, UPLOAD_ERROR_MESSAGES } from "@/lib/utils/events";
import { Logo } from "@/components/ui/primitives";
import { Uploader } from "@/components/upload/uploader";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug).catch(() => null);
  return {
    title: event ? `Upload to ${event.title}` : "Upload",
    description: event ? `Add your photos and videos from ${event.title}.` : undefined,
    robots: { index: false, follow: false },
  };
}

const closedMessages = {
  paused: UPLOAD_ERROR_MESSAGES.EVENT_PAUSED,
  archived: UPLOAD_ERROR_MESSAGES.EVENT_ARCHIVED,
  expired: UPLOAD_ERROR_MESSAGES.EVENT_EXPIRED,
};

export default async function PublicUploadPage({ params }) {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);
  if (!event) notFound();

  const open = event.state === "active" && !event.storageFull;
  const closedMessage = event.storageFull ? UPLOAD_ERROR_MESSAGES.QUOTA_EXCEEDED : closedMessages[event.state];

  return (
    <div className="min-h-dvh bg-white">
      <div className="relative">
        {event.coverUrl ? (
          <div className="relative h-48 overflow-hidden sm:h-64">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={event.coverUrl} alt="" className="size-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-white via-white/10 to-transparent" />
          </div>
        ) : (
          <div className="relative h-32 overflow-hidden bg-gradient-to-br from-brand-100 via-fuchsia-50 to-amber-50 sm:h-40">
            <div className="bg-grid absolute inset-0 opacity-60" />
            <div className="absolute inset-0 bg-gradient-to-t from-white to-transparent" />
          </div>
        )}
      </div>

      <main className="relative mx-auto -mt-10 max-w-xl px-4 pb-16 sm:-mt-14">
        <div className="animate-fade-up">
          {event.organizerName && (
            <p className="text-sm font-medium text-brand-700">Hosted by {event.organizerName}</p>
          )}
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink-950 sm:text-4xl">{event.title}</h1>
          {event.description && <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-line text-ink-500">{event.description}</p>}
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-ink-500">
            {event.expiresAt && open && (
              <span className="flex items-center gap-1.5">
                <CalendarClock className="size-3.5" aria-hidden="true" />
                Open until {format(new Date(event.expiresAt), "MMM d, h:mm a")}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <LockKeyhole className="size-3.5" aria-hidden="true" />
              Only the organizer can see uploads
            </span>
          </div>
        </div>

        <div className="mt-8">
          {open ? (
            <Uploader slug={event.slug} maxFileBytes={getMaxFileBytes()} />
          ) : (
            <div className="flex flex-col items-center rounded-3xl border border-line bg-canvas px-6 py-12 text-center">
              <p className="font-semibold text-ink-950">{EVENT_STATE_LABELS[event.state] === "Accepting uploads" ? "Storage full" : EVENT_STATE_LABELS[event.state]}</p>
              <p className="mt-1 max-w-sm text-sm text-ink-500">{closedMessage}</p>
            </div>
          )}
        </div>

        <footer className="mt-14 flex flex-col items-center gap-2 text-center">
          <Link href="/" className="opacity-80 transition-opacity hover:opacity-100" aria-label="DropTogether">
            <Logo className="scale-90" />
          </Link>
          <p className="text-xs text-ink-400">Files go straight to the organizer&apos;s private storage. No account needed.</p>
        </footer>
      </main>
    </div>
  );
}
