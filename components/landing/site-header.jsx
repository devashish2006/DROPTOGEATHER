import Link from "next/link";
import { Logo } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";

export function SiteHeader({ signedIn }) {
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-white/75 backdrop-blur-xl supports-[backdrop-filter]:bg-white/65">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" aria-label="DropTogether home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-7 text-sm text-ink-500 md:flex">
          <a href="#how-it-works" className="transition-colors hover:text-ink-950">
            How it works
          </a>
          <a href="#features" className="transition-colors hover:text-ink-950">
            Features
          </a>
          <a href="#ownership" className="transition-colors hover:text-ink-950">
            Ownership
          </a>
          <a href="#faq" className="transition-colors hover:text-ink-950">
            FAQ
          </a>
        </nav>
        <div className="flex items-center gap-2">
          {signedIn ? (
            <Button href="/dashboard" size="sm">
              Open dashboard
            </Button>
          ) : (
            <>
              <Button href="/login" variant="ghost" size="sm" className="hidden sm:inline-flex">
                Sign in
              </Button>
              <Button href="/signup" size="sm">
                Get started
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-3 text-sm leading-relaxed text-ink-500">One link. Everyone&apos;s memories. Together.</p>
        </div>
        <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
          <div className="flex flex-col gap-2.5">
            <span className="font-medium text-ink-950">Product</span>
            <a href="#how-it-works" className="text-ink-500 hover:text-ink-950">
              How it works
            </a>
            <a href="#features" className="text-ink-500 hover:text-ink-950">
              Features
            </a>
            <a href="#faq" className="text-ink-500 hover:text-ink-950">
              FAQ
            </a>
          </div>
          <div className="flex flex-col gap-2.5">
            <span className="font-medium text-ink-950">Account</span>
            <Link href="/signup" className="text-ink-500 hover:text-ink-950">
              Create account
            </Link>
            <Link href="/login" className="text-ink-500 hover:text-ink-950">
              Sign in
            </Link>
          </div>
          <div className="flex flex-col gap-2.5">
            <span className="font-medium text-ink-950">Storage</span>
            <a
              href="https://developers.cloudflare.com/r2/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink-500 hover:text-ink-950"
            >
              Cloudflare R2 docs
            </a>
            <a href="#ownership" className="text-ink-500 hover:text-ink-950">
              Data ownership
            </a>
          </div>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-5 py-5 text-xs text-ink-400">
          © {new Date().getFullYear()} DropTogether. Files are stored in your own storage bucket.
        </p>
      </div>
    </footer>
  );
}
