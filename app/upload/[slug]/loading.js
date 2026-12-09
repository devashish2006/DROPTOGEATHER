import { Skeleton } from "@/components/ui/primitives";

export default function UploadLoading() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 px-5 py-10" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-10 w-4/5" />
      <Skeleton className="h-4 w-3/5" />
      <Skeleton className="h-52 rounded-3xl" />
    </div>
  );
}
