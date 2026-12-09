import Link from "next/link";
import { Logo } from "@/components/ui/primitives";
import { AuthNav } from "./auth-nav";

const NAV = [
  ["#showcase", "How it works"],
  ["#features", "Features"],
  ["#speed", "Performance"],
  ["#ownership", "Ownership"],
  ["#faq", "FAQ"],
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink-950">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
        <Link href="/" aria-label="DropTogether home">
          <Logo tone="dark" />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-8 text-sm text-zinc-400 md:flex">
          {NAV.map(([href, label]) => (
            <a key={href} href={href} className="transition-colors hover:text-white">
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <AuthNav />
          <details className="group relative md:hidden">
            <summary className="flex size-9 cursor-pointer list-none items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 [&::-webkit-details-marker]:hidden" aria-label="Menu">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </summary>
            <nav aria-label="Mobile" className="absolute top-11 right-0 z-50 w-56 rounded-xl border border-white/10 bg-ink-900 p-2 shadow-lift">
              {NAV.map(([href, label]) => (
                <a key={href} href={href} className="block rounded-lg px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/10 hover:text-white">
                  {label}
                </a>
              ))}
              <a href="/login" className="block rounded-lg px-3 py-2.5 text-sm text-zinc-300 hover:bg-white/10 hover:text-white sm:hidden">
                Sign in
              </a>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-ink-950 text-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs">
          <Logo tone="dark" />
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">One link. Everyone&apos;s memories. Together.</p>
        </div>
        <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
          <div className="flex flex-col gap-2.5">
            <span className="font-medium text-white">Product</span>
            <a href="#showcase" className="text-zinc-400 hover:text-white">
              How it works
            </a>
            <a href="#features" className="text-zinc-400 hover:text-white">
              Features
            </a>
            <a href="#faq" className="text-zinc-400 hover:text-white">
              FAQ
            </a>
          </div>
          <div className="flex flex-col gap-2.5">
            <span className="font-medium text-white">Account</span>
            <Link href="/signup" className="text-zinc-400 hover:text-white">
              Create account
            </Link>
            <Link href="/login" className="text-zinc-400 hover:text-white">
              Sign in
            </Link>
          </div>
          <div className="flex flex-col gap-2.5">
            <span className="font-medium text-white">Storage</span>
            <a href="#providers" className="text-zinc-400 hover:text-white">
              Supported providers
            </a>
            <a href="#ownership" className="text-zinc-400 hover:text-white">
              Data ownership
            </a>
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-5 py-5 text-xs text-zinc-500">
          © {new Date().getFullYear()} DropTogether. Files are stored in your own storage bucket.
        </p>
      </div>
    </footer>
  );
}
