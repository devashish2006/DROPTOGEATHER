/** Display helpers for the admin panel (pure; safe on server and client). */

const ACTION_LABELS = {
  login: "Signed in",
  logout: "Signed out",
  event_created: "Created an event",
  event_deleted: "Deleted an event",
  storage_connected: "Connected storage",
  storage_removed: "Removed storage",
  gallery_shared: "Shared a gallery",
};

export function actionLabel(action) {
  return ACTION_LABELS[action] || String(action || "").replace(/_/g, " ");
}

export const ACTIONS = Object.keys(ACTION_LABELS);

/** ISO country code -> "🇮🇳 India" style label; falls back to the code. */
export function countryName(code) {
  if (!code) return null;
  const upper = String(code).toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return upper;
  let name = upper;
  try {
    name = new Intl.DisplayNames(["en"], { type: "region" }).of(upper) || upper;
  } catch {
    // older runtimes: keep the code
  }
  const flag = String.fromCodePoint(...[...upper].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
  return `${flag} ${name}`;
}

/** "Mumbai, Maharashtra, 🇮🇳 India" from whatever parts are known. */
export function locationLabel({ city, region, country } = {}) {
  const parts = [city, region && region !== city ? region : null, countryName(country)].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/** Rough "Chrome on Windows" from a user-agent string. */
export function deviceLabel(ua) {
  if (!ua) return null;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : null;
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad|iPod/.test(ua)
        ? "iOS"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  if (!browser && !os) return "Other";
  return [browser, os].filter(Boolean).join(" on ");
}
