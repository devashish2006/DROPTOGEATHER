import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GalleryMock, PhoneMock } from "./art";

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-ink-950 text-white">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-[0.05] [mask-image:linear-gradient(to_bottom,black,transparent_85%)] invert" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pt-14 pb-20 sm:pt-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16 lg:pb-28">
        <div>
          <p className="text-sm font-medium text-brand-300">Event photo and video collection</p>
          <h1 className="font-display mt-4 text-[44px] leading-[1.02] sm:text-6xl lg:text-[72px]">
            Every guest&apos;s photos and videos, in one place.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            Share one link or QR code. Guests upload original-quality files from their phones straight to your own cloud storage. No app, no
            sign-up, nothing compressed.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href="/signup" size="lg" className="group !bg-white !text-ink-950 hover:!bg-zinc-200">
              Create your first event
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Button>
            <Button href="#showcase" size="lg" className="!border !border-white/20 !bg-transparent !text-white hover:!bg-white/10">
              See how it works
            </Button>
          </div>
          <p className="mt-6 text-sm text-zinc-500">Works with Supabase Storage, Cloudflare R2, Amazon S3 and Backblaze B2.</p>
        </div>

        <div className="relative pb-6 sm:pb-10" aria-hidden="true">
          <GalleryMock className="w-full max-w-[600px] lg:ml-auto" />
          <div className="absolute -bottom-2 left-0 hidden sm:block lg:-left-10">
            <PhoneMock />
          </div>
        </div>
      </div>
    </section>
  );
}
