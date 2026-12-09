/**
 * Event state helpers shared by server and client code.
 */

/** Effective state of an event as seen by uploaders. */
export function getEventState(event, now = new Date()) {
  if (!event) return "missing";
  if (event.status === "archived") return "archived";
  if (event.status === "paused") return "paused";
  if (event.expires_at && new Date(event.expires_at) <= now) return "expired";
  return "active";
}

export const EVENT_STATE_LABELS = {
  active: "Accepting uploads",
  paused: "Paused",
  archived: "Archived",
  expired: "Expired",
  missing: "Not found",
};

export const UPLOAD_ERROR_MESSAGES = {
  EVENT_NOT_FOUND: "This upload link doesn't exist or has been removed.",
  EVENT_PAUSED: "The organizer has paused uploads for this event.",
  EVENT_ARCHIVED: "This event has been archived and no longer accepts uploads.",
  EVENT_EXPIRED: "This event is closed. The upload window has ended.",
  FILE_TOO_LARGE: "This file is larger than the allowed size.",
  QUOTA_EXCEEDED: "This event has reached its storage limit.",
  UNSUPPORTED_TYPE: "This file type isn't supported. Use JPG, PNG, WEBP, HEIC, MP4 or MOV.",
  RATE_LIMITED: "Too many uploads in a short time. Please wait a few minutes and try again.",
  STORAGE_UNAVAILABLE: "The organizer's storage isn't available right now. Please try again later.",
};

export function publicUploadUrl(appUrl, slug) {
  return `${appUrl.replace(/\/+$/, "")}/upload/${slug}`;
}
