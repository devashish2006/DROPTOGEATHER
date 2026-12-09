/**
 * Public gallery link helpers shared by server and client code.
 */

/**
 * Effective state of a gallery link.
 *   revoked  the owner deleted the link; it never works again
 *   paused   the owner switched sharing off (can be re-enabled)
 *   expired  the expiry time has passed
 *   active   reachable by anyone who has the link
 *   missing  no such link
 *
 * @param {{ revoked_at?: string|null, is_enabled?: boolean, expires_at?: string|null } | null | undefined} link
 */
export function getGalleryLinkState(link, now = new Date()) {
  if (!link) return "missing";
  if (link.revoked_at) return "revoked";
  if (!link.is_enabled) return "paused";
  if (link.expires_at && new Date(link.expires_at) <= now) return "expired";
  return "active";
}

export const GALLERY_STATE_LABELS = {
  active: "Live",
  paused: "Paused",
  expired: "Expired",
  revoked: "Revoked",
  missing: "Not shared",
};

/** Messages shown to visitors. They reveal nothing beyond the link's own status. */
export const GALLERY_ERROR_MESSAGES = {
  missing: "This gallery link doesn't exist or is no longer available.",
  revoked: "This gallery link is no longer available.",
  paused: "The organizer has paused this gallery. Please check back later.",
  expired: "This gallery link has expired.",
  downloads_disabled: "The organizer has turned off downloads for this gallery.",
  rate_limited: "Too many requests. Please wait a few minutes and try again.",
};

export const GALLERY_TOKEN_PATTERN = /^[A-Za-z0-9]{24,64}$/;

export function publicGalleryUrl(appUrl, token) {
  return `${appUrl.replace(/\/+$/, "")}/gallery/${token}`;
}
