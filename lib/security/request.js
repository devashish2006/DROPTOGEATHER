import "server-only";
import { hashIdentifier } from "./encryption";

/** Best-effort client IP (Vercel sets x-forwarded-for / x-real-ip). */
export function getClientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export function getClientIpHash(request) {
  return hashIdentifier(getClientIp(request));
}

/**
 * Reject cross-site state-changing requests to authenticated APIs (defense in depth
 * on top of SameSite cookies). Returns true when the Origin is acceptable.
 */
export function isSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser clients / same-origin navigations without Origin
  try {
    const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
