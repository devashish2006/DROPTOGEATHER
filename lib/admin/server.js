import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export const ACTIVITY_PAGE_SIZE = 50;

/** Thrown when the admin migration (20261212000000_admin_activity.sql) has not been applied. */
export class AdminSetupError extends Error {}

// PostgREST: unknown function / table; Postgres: unknown column.
const MISSING_SCHEMA_CODES = new Set(["PGRST202", "PGRST205", "42883", "42P01", "42703"]);

function fail(what, error) {
  if (MISSING_SCHEMA_CODES.has(error?.code)) {
    return new AdminSetupError("The admin database migration has not been applied yet.");
  }
  return new Error(`Could not load ${what}: ${error?.message || "unknown error"}`);
}

/** Headline numbers, 30-day series and top locations (one RPC). */
export async function getAdminOverview(days = 30) {
  const { data, error } = await createAdminClient().rpc("admin_overview", { p_days: days });
  if (error) throw fail("admin stats", error);
  return data;
}

/** Every auth user (up to 10k), newest first. */
async function listAllAuthUsers() {
  const admin = createAdminClient();
  const users = [];
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw fail("users", error);
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return users;
}

/**
 * All users with their profile, last-seen location and usage totals,
 * most recently active first.
 */
export async function listAdminUsers() {
  const admin = createAdminClient();
  const [authUsers, { data: profiles, error: profileError }, { data: stats, error: statsError }] = await Promise.all([
    listAllAuthUsers(),
    admin.from("profiles").select("id, full_name, last_seen_at, last_country, last_city"),
    admin.rpc("admin_user_stats"),
  ]);
  if (profileError) throw fail("profiles", profileError);
  if (statsError) throw fail("usage", statsError);

  const profileById = new Map((profiles || []).map((p) => [p.id, p]));
  const statsById = new Map((stats || []).map((s) => [s.user_id, s]));

  return authUsers
    .map((u) => {
      const p = profileById.get(u.id) || {};
      const s = statsById.get(u.id) || {};
      const lastActive = [u.last_sign_in_at, p.last_seen_at].filter(Boolean).sort().pop() || null;
      return {
        id: u.id,
        email: u.email,
        name: p.full_name || u.user_metadata?.full_name || "",
        provider: u.app_metadata?.provider || "email",
        confirmed: Boolean(u.email_confirmed_at),
        createdAt: u.created_at,
        lastSignInAt: u.last_sign_in_at || null,
        lastActiveAt: lastActive,
        country: p.last_country || null,
        city: p.last_city || null,
        events: Number(s.events || 0),
        files: Number(s.files || 0),
        bytes: Number(s.bytes || 0),
        connections: Number(s.connections || 0),
      };
    })
    .sort((a, b) => String(b.lastActiveAt || b.createdAt).localeCompare(String(a.lastActiveAt || a.createdAt)));
}

/** A page of the activity feed, newest first, optionally for one user or action. */
export async function listActivity({ page = 1, userId, action } = {}) {
  const from = (Math.max(1, page) - 1) * ACTIVITY_PAGE_SIZE;
  let query = createAdminClient()
    .from("activity_log")
    .select("id, user_id, action, details, country, region, city, user_agent, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + ACTIVITY_PAGE_SIZE - 1);
  if (userId) query = query.eq("user_id", userId);
  if (action) query = query.eq("action", action);
  const { data, count, error } = await query;
  if (error) throw fail("activity", error);
  return { rows: data || [], total: count || 0 };
}
