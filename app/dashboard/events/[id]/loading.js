import { Skeleton } from "@/components/ui/primitives";

export default function EventLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading event">
      <Skeleton className="h-4 w-28" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-80 max-w-full" />
        <Skeleton className="h-4 w-56" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
      <div className="columns-2 gap-3 md:columns-4">
        {["h-40", "h-56", "h-32", "h-48", "h-36", "h-52", "h-44", "h-32"].map((h, i) => (
          <Skeleton key={i} className={`mb-3 w-full rounded-xl ${h}`} />
        ))}
      </div>
    </div>
  );
}
