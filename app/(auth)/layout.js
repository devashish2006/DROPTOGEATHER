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
      <aside className="hidden bg-ink-950 lg:flex" aria-hidden="true">
        <div className="flex h-full w-full flex-col justify-end p-14 text-white">
          <p className="font-display text-4xl leading-tight">One link for every photo and video from your event.</p>
          <ul className="mt-8 flex max-w-md flex-col gap-3 text-[15px] text-zinc-400">
            <li>Guests upload from their phones. No app or account.</li>
            <li>Files go to your own Supabase, R2, S3 or B2 bucket.</li>
            <li>Originals stay untouched, in full quality.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
