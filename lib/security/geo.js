function decode(value) {
  if (!value) return null;
  try {
    return decodeURIComponent(value).trim() || null;
  } catch {
    return value.trim() || null;
  }
}

/**
 * Coarse location from the hosting platform's geo headers: Vercel
 * (x-vercel-ip-*) or Cloudflare (cf-ip*). Locally both are absent -> nulls.
 */
export function geoFromHeaders(headers) {
  const country = (headers.get("x-vercel-ip-country") || headers.get("cf-ipcountry") || "").trim().toUpperCase();
  return {
    country: /^[A-Z]{2}$/.test(country) && country !== "XX" && country !== "T1" ? country : null,
    region: decode(headers.get("x-vercel-ip-country-region") || headers.get("cf-region"))?.slice(0, 120) || null,
    city: decode(headers.get("x-vercel-ip-city") || headers.get("cf-ipcity"))?.slice(0, 120) || null,
  };
}
