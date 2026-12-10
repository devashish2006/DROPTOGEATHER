/** Who is an admin. Pure, so it can be unit-tested. */

/** Used when ADMIN_EMAILS is not set. */
const DEFAULT_ADMIN_EMAILS = ["mshubh612@gmail.com"];

/** Admin emails, lowercased. ADMIN_EMAILS (comma-separated) overrides the default. */
export function getAdminEmails(raw = process.env.ADMIN_EMAILS) {
  const list = (raw || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.length ? list : DEFAULT_ADMIN_EMAILS;
}

/**
 * True only for a signed-in user whose email is on the admin list AND has been
 * confirmed, so nobody can claim admin by signing up with an unverified address.
 */
export function isAdmin(user, adminEmails = getAdminEmails()) {
  if (!user?.email || !user.email_confirmed_at) return false;
  return adminEmails.includes(user.email.toLowerCase());
}
