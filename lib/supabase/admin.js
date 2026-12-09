import "server-only";
import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env";

let adminClient;

/**
 * Service-role client. BYPASSES Row Level Security.
 * Use only in server code, and only after performing explicit authorization checks
 * (e.g. `.eq("user_id", user.id)`) or for the narrowly-scoped public upload flow.
 */
export function createAdminClient() {
  if (!adminClient) {
    adminClient = createClient(serverEnv.supabaseUrl, serverEnv.supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return adminClient;
}
