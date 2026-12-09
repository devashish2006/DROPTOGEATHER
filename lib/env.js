import "server-only";

/**
 * Server-side environment access with clear error messages.
 * Never import this module from client components.
 */
function required(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

export const serverEnv = {
  get supabaseUrl() {
    return required("NEXT_PUBLIC_SUPABASE_URL");
  },
  get supabaseAnonKey() {
    return required("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  },
  get supabaseServiceRoleKey() {
    return required("SUPABASE_SERVICE_ROLE_KEY");
  },
  get encryptionKey() {
    // R2_ENCRYPTION_KEY is the pre-multi-provider name, still accepted.
    if (!process.env.STORAGE_ENCRYPTION_KEY?.trim() && process.env.R2_ENCRYPTION_KEY?.trim()) {
      return process.env.R2_ENCRYPTION_KEY.trim();
    }
    return required("STORAGE_ENCRYPTION_KEY");
  },
};

export function getAppUrl() {
  const url = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return url.replace(/\/+$/, "");
}
