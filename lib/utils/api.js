import "server-only";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSameOrigin } from "@/lib/security/request";

export function json(data, init) {
  return NextResponse.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init?.headers || {}) },
  });
}

export function apiError(message, status = 400, code) {
  return json({ error: message, ...(code ? { code } : {}) }, { status });
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/**
 * Authenticate an organizer for an API route.
 * Returns { user, supabase } or { response } with a 401/403 to return immediately.
 */
export async function requireUser(request, { checkOrigin = true } = {}) {
  if (checkOrigin && request && request.method !== "GET" && !isSameOrigin(request)) {
    return { response: apiError("Cross-origin request rejected", 403) };
  }
  let result;
  try {
    result = await getCurrentUser();
  } catch {
    return { response: apiError("Authentication service unavailable", 503) };
  }
  if (!result.user) return { response: apiError("You need to sign in", 401) };
  return result;
}

/**
 * Load an event owned by `userId`. Ownership is enforced in the query itself,
 * so another organizer's event id returns 404 (no existence leak).
 */
export async function getOwnedEvent(eventId, userId, columns = "*") {
  if (!/^[0-9a-f-]{36}$/i.test(String(eventId))) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.from("events").select(columns).eq("id", eventId).eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Could not load event");
  return data;
}
