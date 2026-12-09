"use client";

import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

// Supabase keeps the session in a readable cookie (sb-<ref>-auth-token[.n]).
const subscribe = () => () => {};
const signedIn = () => /(?:^|;\s*)sb-[^=]+-auth-token/.test(document.cookie);

/**
 * Header buttons. Detecting the session in the browser (instead of on the server) lets the
 * whole landing page be prerendered and served from the CDN edge, so it paints instantly.
 */
export function AuthNav({ dark = true }) {
  const authed = useSyncExternalStore(subscribe, signedIn, () => false);
  const ghost = dark ? "!text-zinc-300 hover:!bg-white/10 hover:!text-white" : "";
  return authed ? (
    <Button href="/dashboard" size="sm" className={dark ? "!bg-white !text-ink-950 hover:!bg-zinc-200" : ""}>
      Open dashboard
    </Button>
  ) : (
    <>
      <Button href="/login" variant="ghost" size="sm" className={`hidden sm:inline-flex ${ghost}`}>
        Sign in
      </Button>
      <Button href="/signup" size="sm" className={dark ? "!bg-white !text-ink-950 hover:!bg-zinc-200" : ""}>
        Get started
      </Button>
    </>
  );
}
