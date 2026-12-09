import {
  ArrowRight,
  Download,
  FolderLock,
  Gauge,
  KeyRound,
  LockKeyhole,
  QrCode,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProviderLogo } from "@/components/storage/provider-logo";
import { GalleryMock, PhoneMock, SharingMock } from "./art";

function Intro({ eyebrow, title, description, center, dark }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className={`text-sm font-medium ${dark ? "text-brand-300" : "text-brand-600"}`}>{eyebrow}</p>
      <h2 className={`font-display mt-3 text-[34px] leading-[1.08] sm:text-5xl ${dark ? "text-white" : "text-ink-950"}`}>{title}</h2>
      {description && <p className={`mt-5 text-[17px] leading-relaxed ${dark ? "text-zinc-400" : "text-ink-500"}`}>{description}</p>}
    </div>
  );
}

const PROVIDERS = [
  ["supabase", "Supabase Storage"],
  ["cloudflare_r2", "Cloudflare R2"],
  ["amazon_s3", "Amazon S3"],
  ["backblaze_b2", "Backblaze B2"],
];

export function Providers() {
  return (
    <section id="providers" className="scroll-mt-20 border-b border-line bg-white py-8">
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-5 px-5 sm:flex-row sm:justify-between">
        <p className="text-sm text-ink-500">Store files in your own account on</p>
        <ul className="grid grid-cols-2 gap-x-8 gap-y-3 sm:flex sm:gap-10">
          {PROVIDERS.map(([id, name]) => (
            <li key={id} className="flex items-center gap-2.5 text-ink-700">
              <ProviderLogo provider={id} size="sm" />
              <span className="text-sm font-medium whitespace-nowrap">{name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Row({ eyebrow, title, body, points, visual, flip }) {
  return (
    <div className={`grid items-center gap-12 lg:grid-cols-2 lg:gap-20 ${flip ? "lg:[&>*:first-child]:order-2" : ""}`}>
      <div>
        <p className="text-sm font-medium text-brand-600">{eyebrow}</p>
        <h3 className="font-display mt-3 text-[30px] leading-[1.1] text-ink-950 sm:text-4xl">{title}</h3>
        <p className="mt-5 max-w-md text-[17px] leading-relaxed text-ink-500">{body}</p>
        <ul className="mt-7 flex flex-col gap-3">
          {points.map((p) => (
            <li key={p} className="flex items-start gap-3 text-[15px] text-ink-700">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
                <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m3.5 8.5 3 3 6-7" /></svg>
              </span>
              {p}
            </li>
          ))}
        </ul>
      </div>
      <div className="relative">{visual}</div>
    </div>
  );
}

export function Showcase() {
  return (
    <section id="showcase" className="defer-paint scroll-mt-16 bg-canvas py-16 sm:py-24">
      <div className="mx-auto flex max-w-7xl flex-col gap-20 px-5 sm:gap-28">
        <Intro center eyebrow="The product" title="How it works" description="Set up an event, share the link at the venue, and the photos and videos arrive in your own storage." />

        <Row
          eyebrow="1 · Collect"
          title="Guests upload in a few taps."
          body="Guests scan the QR code and pick files. Uploads run in parallel, straight from the phone to your bucket, at full quality."
          points={["Camera capture, drag & drop and bulk select", "Live progress per file with automatic retries", "HEIC, JPG, PNG, WEBP, MP4 and MOV"]}
          visual={
            <div className="relative mx-auto flex max-w-md justify-center">
              <div className="absolute inset-0 -z-10 rounded-3xl bg-brand-50" />
              <div className="py-10">
                <PhoneMock />
              </div>
            </div>
          }
        />

        <Row
          flip
          eyebrow="2 · Relive"
          title="One gallery for everything."
          body="Uploads appear in a responsive gallery. Filter photos and videos, play clips in a full-screen viewer and swipe through on mobile."
          points={["Lazy-loaded grid that handles thousands of files", "Select many and download a ZIP of originals", "No compression, ever: byte-for-byte originals"]}
          visual={<GalleryMock className="w-full" cols={3} />}
        />

        <Row
          eyebrow="3 · Share"
          title="Decide who sees the gallery."
          body="The gallery has its own private link and QR code, separate from the upload link. Pause it, set an expiry, turn downloads off or revoke it. Changes apply on the next request."
          points={["Long random links that can't be guessed", "Optional expiry date and time", "Revoke and regenerate whenever you like"]}
          visual={<SharingMock className="w-full" />}
        />
      </div>
    </section>
  );
}

const FEATURES = [
  [UploadCloud, "Direct to your bucket", "Files go from the guest's device to your storage over short-lived signed URLs. They never pass through our servers."],
  [QrCode, "QR code and link", "Print the QR code on table cards or screens. One scan opens the uploader."],
  [Smartphone, "Built for phones", "Camera roll, camera capture and drag and drop, with progress for every file."],
  [Gauge, "Limits you control", "Set a storage quota and expiry per event, or pause uploads at any time."],
  [ShieldCheck, "Verified uploads", "Size and file signature are checked after upload. Files that don't match are removed."],
  [Download, "Original ZIP downloads", "Select files or download everything as one ZIP of untouched originals."],
];

export function Features() {
  return (
    <section id="features" className="defer-paint scroll-mt-16 py-16 sm:py-24">
      <div className="mx-auto max-w-7xl px-5">
        <Intro eyebrow="Features" title="What you get" description="Made for weddings, college fests, hackathons, birthdays and trips: anywhere a crowd takes photos you want to keep." />
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([Icon, title, body]) => (
            <div key={title} className="bg-white p-6 sm:p-7">
              <Icon className="size-5 text-brand-600" aria-hidden="true" />
              <h3 className="mt-4 font-semibold text-ink-950">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Speed() {
  const points = [
    ["Direct uploads", "Bytes travel from the device to your bucket. Nothing is buffered, re-encoded or proxied by us, and several files upload at once."],
    ["Fast galleries", "A page of files is signed in one request, images and videos load as they scroll into view, and the first photos load first."],
    ["Instant pages", "The marketing pages are served from the edge, and every app screen shows a loading state immediately while data arrives."],
  ];
  return (
    <section id="speed" className="defer-paint scroll-mt-16 bg-ink-950 py-16 text-white sm:py-24">
      <div className="mx-auto max-w-7xl px-5">
        <Intro dark eyebrow="Performance" title="Built to stay out of the way" description="Uploading, browsing and downloading are all tuned to be quick, even with thousands of files." />
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 md:grid-cols-3">
          {points.map(([t, b]) => (
            <div key={t} className="bg-ink-950 p-6 sm:p-8">
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{b}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Ownership() {
  const points = [
    { icon: FolderLock, title: "Your bucket, your files", body: "Files live in your own cloud account. Cancel any time and everything stays exactly where it is." },
    { icon: LockKeyhole, title: "Private by default", body: "Your bucket stays private. Viewing and downloading use signed links that expire within minutes." },
    { icon: KeyRound, title: "Encrypted credentials", body: "Your storage secret is encrypted with AES-256-GCM before it touches our database and never returns to a browser." },
    { icon: Users, title: "Guests can only add", body: "Upload links can't list, read or delete anything. Each one-time URL writes to one random key." },
  ];
  return (
    <section id="ownership" className="defer-paint scroll-mt-16 py-16 sm:py-24">
      <div className="mx-auto grid max-w-7xl gap-14 px-5 lg:grid-cols-[1fr_1.2fr] lg:gap-20">
        <div>
          <Intro eyebrow="Privacy & ownership" title="Your files stay yours" description="DropTogether stores only metadata such as event names, file names and sizes. Every photo and video lives in storage you own." />
          <Button href="/signup" variant="brand" className="group mt-8">
            Connect your storage
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {points.map((p) => (
            <div key={p.title} className="rounded-2xl border border-line bg-white p-6 shadow-soft">
              <p.icon className="size-5 text-brand-600" aria-hidden="true" />
              <h3 className="mt-4 font-semibold text-ink-950">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">{p.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const faqs = [
  { q: "Do my guests need an account or an app?", a: "No. They open the link or scan the QR code, optionally type their name, and pick files. It works in any modern mobile or desktop browser." },
  { q: "Where are the files actually stored?", a: "In your own bucket on Supabase Storage, Cloudflare R2, Amazon S3 or Backblaze B2. DropTogether never stores your photos or videos. We keep only metadata such as file names, sizes and who uploaded them." },
  { q: "Are photos compressed?", a: "Never. Files are uploaded and downloaded byte-for-byte, including HEIC photos from iPhones and full-resolution MP4/MOV videos." },
  { q: "Can I share the gallery with people who didn't upload?", a: "Yes. Create a public gallery link with its own QR code. You can pause it, set an expiry, turn downloads off or revoke it at any time." },
  { q: "What file types and sizes are supported?", a: "JPG, PNG, WEBP, HEIC, MP4 and MOV, up to 100 MB per file by default. You can also cap the total storage per event." },
  { q: "Can someone with the upload link see other people's uploads?", a: "No. Upload links can only add new files. Only you, signed in as the organizer, or people you give the separate gallery link to can browse them." },
];

export function Faq() {
  return (
    <section id="faq" className="defer-paint scroll-mt-16 border-t border-line bg-canvas py-16 sm:py-24">
      <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[1fr_1.6fr]">
        <Intro eyebrow="FAQ" title="Frequently asked questions" />
        <div className="divide-y divide-line rounded-2xl border border-line bg-white shadow-soft">
          {faqs.map((f) => (
            <details key={f.q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink-950">
                {f.q}
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line text-ink-500 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-500">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="px-5 pb-16 sm:pb-24">
      <div className="mx-auto max-w-7xl rounded-3xl bg-ink-950 px-6 py-14 text-center text-white sm:py-20">
        <h2 className="font-display mx-auto max-w-2xl text-[34px] leading-[1.08] sm:text-5xl">Set up your next event in about five minutes.</h2>
        <p className="mx-auto mt-4 max-w-xl text-base text-zinc-400">Connect your storage, create an event and share the link.</p>
        <div className="mt-8 flex justify-center">
          <Button href="/signup" size="lg" className="!bg-white !text-ink-950 hover:!bg-zinc-200">
            Create your first event
          </Button>
        </div>
      </div>
    </section>
  );
}
