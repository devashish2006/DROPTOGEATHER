import Link from "next/link";
import { Logo } from "@/components/ui/primitives";

export default function AuthLayout({ children }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" aria-label="DropTogether home" className="self-start">
          <Logo />
        </Link>
        <main className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-sm animate-fade-up">{children}</div>
        </main>
        <p className="text-xs text-ink-400">Your files stay in your own storage bucket.</p>
      </div>
      <aside className="relative hidden overflow-hidden bg-ink-950 lg:block" aria-hidden="true">
        <div className="bg-grid absolute inset-0 opacity-[0.08] invert" />
        <div className="absolute -top-24 -right-24 size-[520px] rounded-full bg-brand-600/30 blur-3xl" />
        <div className="absolute -bottom-32 -left-20 size-[420px] rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="relative flex h-full flex-col justify-end p-14 text-white">
          <blockquote className="max-w-md text-2xl leading-snug font-medium tracking-tight">
            &ldquo;We put the QR code on every table. By the next morning we had 1,400 photos and 90 videos from 160 guests,
            all in one place.&rdquo;
          </blockquote>
          <p className="mt-5 text-sm text-zinc-400">How DropTogether is meant to feel at your next event.</p>
        </div>
      </aside>
    </div>
  );
}
