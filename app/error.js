"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }) {
  const configError = /Missing required environment variable|STORAGE_ENCRYPTION_KEY|R2_ENCRYPTION_KEY/.test(error?.message || "");
  return (
    <main className="flex min-h-[60dvh] flex-1 flex-col items-center justify-center px-6 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-red-50">
        <AlertTriangle className="size-6 text-red-600" aria-hidden="true" />
      </div>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink-950">
        {configError ? "DropTogether isn't configured yet" : "Something went wrong"}
      </h1>
      <p className="mt-2 max-w-md text-ink-500">
        {configError
          ? "Required environment variables are missing on the server. See .env.example and the README setup steps."
          : "An unexpected error occurred. Please try again."}
      </p>
      {error?.digest && <p className="mt-2 font-mono text-xs text-ink-400">Reference: {error.digest}</p>}
      <div className="mt-8 flex gap-2">
        <Button onClick={() => reset()}>Try again</Button>
        <Button href="/" variant="secondary">
          Home
        </Button>
      </div>
    </main>
  );
}
