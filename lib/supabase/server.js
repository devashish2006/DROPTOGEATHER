import { cache } from "react";
import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { serverEnv } from "@/lib/env";

/**
 * Supabase client bound to the current user's session (anon key + cookies).
 * All queries run under Row Level Security as the signed-in organizer.
 */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(serverEnv.supabaseUrl, serverEnv.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are refreshed by the proxy instead.
        }
      },
    },
  });
}

/**
 * Returns the authenticated user, verified against Supabase Auth (not just the cookie).
 * @returns {Promise<{ supabase: any, user: import('@supabase/supabase-js').User | null }>}
 */
async function loadCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return { supabase, user: null };
  return { supabase, user };
}

/** Deduplicated per request: the layout and the page share one auth round-trip. */
export const getCurrentUser = cache(loadCurrentUser);
