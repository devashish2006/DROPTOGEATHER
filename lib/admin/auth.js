import "server-only";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { getAdminEmails, isAdmin } from "@/lib/admin/access";

export { getAdminEmails, isAdmin };

/**
 * For admin pages: returns the admin user, or renders a 404 for everyone else
 * (the panel's existence is not revealed to non-admins).
 */
export async function requireAdminPage() {
  const { user } = await getCurrentUser();
  if (!isAdmin(user)) notFound();
  return user;
}
