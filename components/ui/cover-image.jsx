import { cn } from "@/lib/utils/cn";

/**
 * Shows a cover image whole, whatever its aspect ratio: the full image is
 * fitted (object-contain) over a blurred, cropped copy of itself that fills
 * the frame. Nothing important (faces, text) gets cropped away.
 * The parent sets the size (e.g. aspect-[16/9] or h-64) and must be `relative`.
 */
export function CoverImage({ src, alt = "", className, imgClassName }) {
  return (
    <div className={cn("absolute inset-0 overflow-hidden bg-ink-950", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover opacity-70 blur-2xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className={cn("relative size-full object-contain", imgClassName)} />
    </div>
  );
}
