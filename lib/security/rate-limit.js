import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { apiError } from "@/lib/utils/api";

/**
 * Database-backed fixed-window rate limiter. Works across serverless instances
 * (an in-memory limiter would reset on every cold start).
 *
 * @returns {Promise<"ok" | "limited" | "unavailable">}
 */
export async function rateLimit(key, { windowSeconds, max }) {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("check_rate_limit", {
      p_key: key,
      p_window_seconds: windowSeconds,
      p_max: max,
    });
    if (error) {
      console.error("rate limiter unavailable:", error.message);
      return "unavailable";
    }
    return data === true ? "ok" : "limited";
  } catch (e) {
    console.error("rate limiter unavailable:", e?.message);
    return "unavailable";
  }
}

/**
 * Enforce one or more limits. Fails closed: if the limiter can't be reached the
 * request is rejected (503) rather than allowing unlimited traffic.
 * Returns null when allowed, otherwise a Response to return.
 *
 * @param {Array<[string, { windowSeconds: number, max: number }]>} checks
 */
export async function enforceRateLimits(checks, limitedMessage = "Too many requests. Please wait a few minutes and try again.") {
  const results = await Promise.all(checks.map(([key, limit]) => rateLimit(key, limit)));
  if (results.includes("unavailable")) {
    return apiError("The service is temporarily unavailable. Please try again shortly.", 503, "UNAVAILABLE");
  }
  if (results.includes("limited")) return apiError(limitedMessage, 429, "RATE_LIMITED");
  return null;
}

export const LIMITS = {
  // Upload authorization requests per IP per event (each may contain several files)
  uploadInitPerIp: { windowSeconds: 600, max: 60 },
  // Total upload authorizations per event across all IPs
  uploadInitPerEvent: { windowSeconds: 600, max: 1500 },
  // Completion notifications per IP
  uploadCompletePerIp: { windowSeconds: 600, max: 600 },
  // Organizer connection tests
  storageTestPerUser: { windowSeconds: 600, max: 20 },
  // ZIP downloads per user
  zipPerUser: { windowSeconds: 600, max: 20 },
  // Public gallery: page loads / file listings per IP, and across all visitors of one link
  galleryViewPerIp: { windowSeconds: 600, max: 240 },
  galleryViewPerLink: { windowSeconds: 600, max: 6000 },
  // Single original-file downloads per IP
  galleryDownloadPerIp: { windowSeconds: 600, max: 200 },
  // ZIP downloads are expensive (they stream from the organizer's bucket)
  galleryZipPerIp: { windowSeconds: 600, max: 8 },
  galleryZipPerLink: { windowSeconds: 600, max: 60 },
};
