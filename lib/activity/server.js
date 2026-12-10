import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashIdentifier } from "@/lib/security/encryption";
import { geoFromHeaders } from "@/lib/security/geo";

/** Profiles' last_seen_at is refreshed at most this often per user. */
const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000;

function ipFromHeaders(headers) {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip") || null;
}

/** Everything we record about where a request came from. Read eagerly, before after(). */
export function requestContext(headers) {
  let ipHash = null;
  const ip = ipFromHeaders(headers);
  if (ip) {
    try {
      ipHash = hashIdentifier(ip);
    } catch {
      ipHash = null;
    }
  }
  return {
    ...geoFromHeaders(headers),
    ip_hash: ipHash,
    user_agent: (headers.get("user-agent") || "").slice(0, 400) || null,
  };
}

async function writeActivity(row) {
  try {
    const admin = createAdminClient();
    const query = row.dedupe_key
      ? admin.from("activity_log").upsert(row, { onConflict: "dedupe_key", ignoreDuplicates: true })
      : admin.from("activity_log").insert(row);
    await query;
  } catch {
    // Activity logging must never break the user's request.
  }
}

/**
 * Record an organizer action after the response is sent.
 * @param {Headers} headers request headers (request.headers, or await headers())
 */
export function logActivity(headers, { userId, action, details, dedupeKey }) {
  const ctx = requestContext(headers);
  after(() =>
    writeActivity({ user_id: userId ?? null, action, details: details || {}, dedupe_key: dedupeKey || null, ...ctx })
  );
}

/**
 * Called on every dashboard page view: records each new sign-in once (keyed on
 * Supabase's last_sign_in_at, so it also covers email-link sign-ins) and keeps the
 * profile's last-seen time and location fresh (throttled).
 */
export function trackSession(headers, user) {
  if (!user?.id) return;
  const ctx = requestContext(headers);
  after(async () => {
    if (user.last_sign_in_at) {
      await writeActivity({
        user_id: user.id,
        action: "login",
        details: { method: user.app_metadata?.provider || "email" },
        dedupe_key: `login:${user.id}:${user.last_sign_in_at}`,
        ...ctx,
      });
    }
    try {
      const cutoff = new Date(Date.now() - LAST_SEEN_THROTTLE_MS).toISOString();
      const update = { last_seen_at: new Date().toISOString() };
      if (ctx.country) {
        update.last_country = ctx.country;
        update.last_city = ctx.city;
      }
      await createAdminClient()
        .from("profiles")
        .update(update)
        .eq("id", user.id)
        .or(`last_seen_at.is.null,last_seen_at.lt.${cutoff}`);
    } catch {
      // best-effort
    }
  });
}
