"use client";

import { createBrowserClient } from "@supabase/ssr";

let browserClient;

/** Supabase client for Client Components (anon key, user session from cookies). */
export function createClient() {
  if (!browserClient) {
    browserClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );
  }
  return browserClient;
}
