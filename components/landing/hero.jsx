import { ArrowRight, Check, CloudUpload, ImageIcon, Play, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";

const tiles = [
  { h: "h-28", from: "from-amber-200", to: "to-rose-300", label: "Aditi" },
  { h: "h-40", from: "from-sky-200", to: "to-indigo-300", label: "Rahul", video: true },
  { h: "h-32", from: "from-emerald-200", to: "to-teal-300", label: "Meera" },
  { h: "h-36", from: "from-violet-200", to: "to-fuchsia-300", label: "Sam" },
  { h: "h-24", from: "from-orange-200", to: "to-amber-300", label: "Kabir", video: true },
  { h: "h-32", from: "from-rose-200", to: "to-pink-300", label: "Zoya" },
];

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_70%)]" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[880px] -translate-x-1/2 rounded-full bg-brand-200/40 blur-3xl" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pt-16 pb-20 md:pt-24 lg:grid-cols-[1.05fr_1fr] lg:pb-28">
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 py-1 pr-3 pl-1 text-[13px] text-ink-700 shadow-soft backdrop-blur">
            <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-medium text-white">New</span>
            Bring your own storage: Supabase, R2, S3 or B2
          </span>
          <h1 className="mt-6 text-[44px] leading-[1.02] font-semibold tracking-[-0.035em] text-ink-950 sm:text-6xl lg:text-[68px]">
            Every photo.
            <br />
            <span className="bg-gradient-to-r from-brand-600 via-brand-500 to-fuchsia-500 bg-clip-text text-transparent">
              One place.
            </span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-500">
            Collect everyone&apos;s photos and videos with one simple link. No accounts required for upload. Your files,
            your cloud storage.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href="/signup" size="lg" className="group">
              Create your first event
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Button>
            <Button href="#how-it-works" variant="secondary" size="lg">
              See how it works
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-500">
            {["Original quality, never compressed", "Guests don't sign up", "Private bucket by default"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="size-4 text-brand-600" aria-hidden="true" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        {/* Product visual: phone upload screen + organizer gallery */}
        <div className="relative animate-fade-up [animation-delay:120ms]" aria-hidden="true">
          <div className="rounded-[28px] border border-line bg-white/90 p-3 shadow-lift backdrop-blur">
            <div className="flex items-center justify-between px-2 pt-1 pb-3">
              <div className="flex items-center gap-2">
                <div className="size-2.5 rounded-full bg-zinc-200" />
                <div className="size-2.5 rounded-full bg-zinc-200" />
                <div className="size-2.5 rounded-full bg-zinc-200" />
              </div>
              <div className="rounded-md bg-canvas px-3 py-1 font-mono text-[11px] text-ink-500">
                Priya &amp; Arjun · Sangeet Night
              </div>
              <div className="w-10" />
            </div>
            <div className="columns-3 gap-2.5 rounded-2xl bg-canvas p-2.5">
              {tiles.map((t, i) => (
                <div
                  key={i}
                  className={`relative mb-2.5 break-inside-avoid overflow-hidden rounded-xl bg-gradient-to-br ${t.from} ${t.to} ${t.h}`}
                >
                  {t.video && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="flex size-8 items-center justify-center rounded-full bg-white/80 backdrop-blur">
                        <Play className="size-3.5 fill-ink-950 text-ink-950" />
                      </div>
                    </div>
                  )}
                  <span className="absolute bottom-1.5 left-1.5 rounded-md bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-ink-700 backdrop-blur">
                    {t.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="absolute -bottom-8 -left-4 w-56 rounded-[22px] border border-line bg-white p-4 shadow-lift sm:-left-10">
            <div className="flex items-center gap-2 text-[13px] font-medium text-ink-950">
              <CloudUpload className="size-4 text-brand-600" />
              Uploading 3 files
            </div>
            {[92, 64, 18].map((p, i) => (
              <div key={i} className="mt-3">
                <div className="mb-1 flex items-center justify-between text-[11px] text-ink-500">
                  <span className="flex items-center gap-1">
                    <ImageIcon className="size-3" /> IMG_04{i + 2}.HEIC
                  </span>
                  <span>{p}%</span>
                </div>
                <div className="h-1 rounded-full bg-zinc-100">
                  <div className="h-1 rounded-full bg-brand-500" style={{ width: `${p}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="absolute -top-6 -right-2 hidden items-center gap-3 rounded-2xl border border-line bg-white p-3 pr-4 shadow-lift sm:flex">
            <div className="flex size-10 items-center justify-center rounded-xl bg-ink-950">
              <QrCode className="size-5 text-white" />
            </div>
            <div>
              <div className="text-[13px] font-medium text-ink-950">Scan to upload</div>
              <div className="font-mono text-[11px] text-ink-500">/upload/k7Hq2…</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
