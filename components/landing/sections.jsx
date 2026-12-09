import {
  ArrowRight,
  Cloud,
  Download,
  FolderLock,
  Gauge,
  KeyRound,
  Link2,
  LockKeyhole,
  QrCode,
  ShieldCheck,
  Smartphone,
  Timer,
  UploadCloud,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";

function SectionIntro({ eyebrow, title, description, center }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className="text-sm font-medium text-brand-600">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-ink-950 sm:text-[40px] sm:leading-[1.1]">
        {title}
      </h2>
      {description && <p className="mt-4 text-[17px] leading-relaxed text-ink-500">{description}</p>}
    </div>
  );
}

export function HowItWorks() {
  const steps = [
    {
      icon: Cloud,
      title: "Connect your storage",
      body: "Supabase Storage, Cloudflare R2, Amazon S3 or Backblaze B2. We test read, write and delete access before saving anything.",
    },
    {
      icon: QrCode,
      title: "Create an event",
      body: "Name it, set an optional expiry and storage limit. You get a private, unguessable link and a printable QR code.",
    },
    {
      icon: Users,
      title: "Guests drop their files",
      body: "Anyone with the link uploads originals from their phone or laptop. No app, no sign-up, no compression.",
    },
    {
      icon: Download,
      title: "Everything, in one place",
      body: "Browse the gallery, filter photos and videos, and download individual files or a ZIP of everything.",
    },
  ];
  return (
    <section id="how-it-works" className="scroll-mt-20 border-t border-line bg-canvas py-24">
      <div className="mx-auto max-w-6xl px-5">
        <SectionIntro
          eyebrow="How it works"
          title="From scattered chats to one folder in four steps."
          description="Stop chasing people across WhatsApp threads and expiring Drive links. Share one link at the venue and let the memories come to you."
        />
        <ol className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="group relative rounded-2xl border border-line bg-white p-6 shadow-soft transition-shadow hover:shadow-lift">
              <div className="flex items-center justify-between">
                <div className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors group-hover:bg-brand-600 group-hover:text-white">
                  <s.icon className="size-5" aria-hidden="true" />
                </div>
                <span className="font-mono text-xs text-ink-400">0{i + 1}</span>
              </div>
              <h3 className="mt-6 font-semibold text-ink-950">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Features() {
  const features = [
    { icon: Link2, title: "One link, any device", body: "A clean upload page that works in every mobile browser, including camera capture." },
    { icon: UploadCloud, title: "Direct to your bucket", body: "Files go from the guest's device straight to your bucket with short-lived signed URLs. They never pass through our servers." },
    { icon: Smartphone, title: "Built for phones", body: "Drag and drop on desktop, tap to pick from the camera roll on mobile, with live progress for each file." },
    { icon: Gauge, title: "Limits you control", body: "Set per-event storage quotas and expiry dates, or pause uploads with one click." },
    { icon: ShieldCheck, title: "Verified uploads", body: "Every file is checked after upload: real size, real file signature. Anything that doesn't match is removed." },
    { icon: Download, title: "Bulk ZIP downloads", body: "Select dozens of files or the whole event and stream them out as one ZIP, straight from storage." },
  ];
  return (
    <section id="features" className="scroll-mt-20 py-24">
      <div className="mx-auto max-w-6xl px-5">
        <SectionIntro
          center
          eyebrow="Features"
          title="Everything a gathering needs. Nothing it doesn't."
          description="Built for weddings, college fests, hackathons, birthdays and trips: anywhere a crowd takes photos you want to keep."
        />
        <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="bg-white p-7">
              <f.icon className="size-5 text-brand-600" aria-hidden="true" />
              <h3 className="mt-4 font-semibold text-ink-950">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">{f.body}</p>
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
    { icon: KeyRound, title: "Encrypted credentials", body: "Your storage secret is encrypted with AES-256-GCM before it touches our database and is never sent back to a browser." },
    { icon: Timer, title: "Guests can only add", body: "Upload links can't list, read or delete anything in your bucket. Each one-time URL writes to one random key." },
  ];
  return (
    <section id="ownership" className="scroll-mt-20 bg-ink-950 py-24 text-white">
      <div className="mx-auto grid max-w-6xl gap-14 px-5 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <p className="text-sm font-medium text-brand-300">Privacy &amp; ownership</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] sm:text-[40px] sm:leading-[1.1]">
            We store the guest list, not the photos.
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-zinc-400">
            DropTogether keeps only metadata: event names, file names, sizes. Every photo and video is written to storage
            you own and control. There is no central DropTogether file store to leak, sell or lose.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {points.map((p) => (
            <div key={p.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <p.icon className="size-5 text-brand-300" aria-hidden="true" />
              <h3 className="mt-4 font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{p.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function R2Explainer() {
  return (
    <section className="py-24">
      <div className="mx-auto max-w-6xl px-5">
        <div className="grid items-center gap-12 rounded-3xl border border-line bg-gradient-to-br from-white to-brand-50/60 p-8 shadow-soft md:p-12 lg:grid-cols-2">
          <div>
            <p className="text-sm font-medium text-brand-600">Why Cloudflare R2</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] text-ink-950">
              Cheap to store. Free to download.
            </h2>
            <p className="mt-4 leading-relaxed text-ink-500">
              R2 is S3-compatible object storage with <strong className="font-medium text-ink-900">zero egress fees</strong>, so
              downloading 40 GB of wedding videos doesn&apos;t come with a surprise bill. Its free tier includes 10 GB of storage
              each month, which covers a typical event.
            </p>
            <Button href="/signup" className="mt-7 group" variant="brand">
              Connect your bucket
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Button>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            {[
              ["$0", "egress fees for downloads"],
              ["10 GB", "free storage every month"],
              ["S3 API", "standard, portable tooling"],
              ["Private", "bucket with signed URLs"],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-line bg-white p-5">
                <dt className="text-2xl font-semibold tracking-tight text-ink-950">{k}</dt>
                <dd className="mt-1 text-sm text-ink-500">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

const faqs = [
  {
    q: "Do my guests need an account or an app?",
    a: "No. They open the link or scan the QR code, optionally type their name, and pick files. It works in any modern mobile or desktop browser.",
  },
  {
    q: "Where are the files actually stored?",
    a: "In your own bucket on Supabase Storage, Cloudflare R2, Amazon S3 or Backblaze B2. DropTogether never stores your photos or videos. We keep only metadata such as file names, sizes and who uploaded them.",
  },
  {
    q: "Are photos compressed?",
    a: "Never. Files are uploaded byte-for-byte to your bucket, including HEIC photos from iPhones and full-resolution MP4/MOV videos.",
  },
  {
    q: "What file types and sizes are supported?",
    a: "JPG, PNG, WEBP, HEIC, MP4 and MOV, up to 100 MB per file. You can also cap the total storage per event.",
  },
  {
    q: "Can someone with the link see other people's uploads?",
    a: "No. Upload links can only add new files. Only you, signed in as the organizer, can browse, download or delete them.",
  },
  {
    q: "What does it cost to store files on R2?",
    a: "Cloudflare includes 10 GB per month for free. Beyond that, R2 charges a small per-GB monthly fee, and downloads are free. You pay Cloudflare directly.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t border-line bg-canvas py-24">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 lg:grid-cols-[1fr_1.6fr]">
        <SectionIntro eyebrow="FAQ" title="Questions, answered." />
        <div className="divide-y divide-line rounded-2xl border border-line bg-white shadow-soft">
          {faqs.map((f) => (
            <details key={f.q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink-950">
                {f.q}
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-line text-ink-500 transition-transform group-open:rotate-45">
                  +
                </span>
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
    <section className="py-24">
      <div className="mx-auto max-w-3xl px-5 text-center">
        <h2 className="text-3xl font-semibold tracking-[-0.025em] text-ink-950 sm:text-5xl">
          Your next event deserves one album.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-[17px] text-ink-500">
          Set it up in about five minutes. Share the link before the first toast.
        </p>
        <div className="mt-8 flex justify-center">
          <Button href="/signup" size="lg">
            Create your first event
          </Button>
        </div>
      </div>
    </section>
  );
}
