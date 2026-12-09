import Link from "next/link";
import { LinkIcon } from "lucide-react";
import { Logo } from "@/components/ui/primitives";

export default function UploadNotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-canvas ring-1 ring-line">
        <LinkIcon className="size-6 text-ink-400" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink-950">This upload link doesn&apos;t work</h1>
      <p className="mt-2 max-w-sm text-ink-500">
        The event may have been deleted, or the link was copied incorrectly. Ask the organizer to share it again.
      </p>
      <Link href="/" className="mt-10 opacity-80 hover:opacity-100">
        <Logo />
      </Link>
    </main>
  );
}
