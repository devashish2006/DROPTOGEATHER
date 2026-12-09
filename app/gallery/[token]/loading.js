import { Skeleton } from "@/components/ui/primitives";

export default function GalleryLoading() {
  return (
    <div className="min-h-dvh bg-canvas" aria-busy="true" aria-label="Loading gallery">
      <div className="h-[300px] animate-pulse bg-ink-950 sm:h-[380px]" />
      <div className="mx-auto max-w-7xl px-3 py-6 sm:px-6">
        <div className="columns-2 gap-3 md:columns-3 xl:columns-4">
          {["h-60", "h-44", "h-52", "h-72", "h-48", "h-64", "h-40", "h-56"].map((h, i) => (
            <Skeleton key={i} className={`mb-3 w-full rounded-2xl ${h}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
