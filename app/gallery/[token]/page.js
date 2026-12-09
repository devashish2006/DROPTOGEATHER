import { headers } from "next/headers";
import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { getPublicGalleryPage } from "@/lib/gallery/server";
import { GALLERY_ERROR_MESSAGES } from "@/lib/utils/gallery";
import { Logo } from "@/components/ui/primitives";
import { PublicGallery } from "@/components/gallery/public-gallery";

export const dynamic = "force-dynamic";

// Never indexed, never leaks the secret link through the Referer header.
export const metadata = {
  title: "Event gallery",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function PublicGalleryPage({ params }) {
  const { token } = await params;
  let result;
  try {
    result = await getPublicGalleryPage(token, await headers());
  } catch {
    result = { state: "unavailable" };
  }

  if (result.state !== "active") {
    const message =
      result.state === "unavailable"
        ? "The gallery is temporarily unavailable. Please try again shortly."
        : GALLERY_ERROR_MESSAGES[result.state] || GALLERY_ERROR_MESSAGES.missing;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 text-center">
        <Logo className="mb-10" />
        <div className="flex size-14 items-center justify-center rounded-2xl border border-line bg-white shadow-soft">
          <LockKeyhole className="size-6 text-ink-400" aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-ink-950">This gallery isn&apos;t available</h1>
        <p className="mt-2 max-w-sm text-[15px] text-ink-500">{message}</p>
        <Link href="/" className="mt-8 text-sm font-medium text-brand-600 hover:text-brand-700">
          Learn about DropTogether
        </Link>
      </div>
    );
  }

  return <PublicGallery token={token} gallery={result.gallery} />;
}
