import { test } from "node:test";
import assert from "node:assert/strict";
import { getAdminEmails, isAdmin } from "@/lib/admin/access";
import { geoFromHeaders } from "@/lib/security/geo";
import { actionLabel, deviceLabel, locationLabel } from "@/lib/admin/format";

const confirmed = "2026-12-01T00:00:00Z";

test("admin list defaults to the owner and honours ADMIN_EMAILS", () => {
  assert.deepEqual(getAdminEmails(""), ["mshubh612@gmail.com"]);
  assert.deepEqual(getAdminEmails(" A@x.com, b@y.com ,"), ["a@x.com", "b@y.com"]);
});

test("only a confirmed admin email is an admin", () => {
  const list = ["mshubh612@gmail.com"];
  assert.equal(isAdmin({ email: "MShubh612@gmail.com", email_confirmed_at: confirmed }, list), true);
  assert.equal(isAdmin({ email: "mshubh612@gmail.com", email_confirmed_at: null }, list), false);
  assert.equal(isAdmin({ email: "someone@gmail.com", email_confirmed_at: confirmed }, list), false);
  assert.equal(isAdmin(null, list), false);
});

test("geo comes from Vercel or Cloudflare headers, and is null locally", () => {
  const vercel = new Headers({ "x-vercel-ip-country": "IN", "x-vercel-ip-country-region": "MH", "x-vercel-ip-city": "Navi%20Mumbai" });
  assert.deepEqual(geoFromHeaders(vercel), { country: "IN", region: "MH", city: "Navi Mumbai" });
  assert.deepEqual(geoFromHeaders(new Headers({ "cf-ipcountry": "us" })), { country: "US", region: null, city: null });
  assert.deepEqual(geoFromHeaders(new Headers({ "cf-ipcountry": "XX" })), { country: null, region: null, city: null });
  assert.deepEqual(geoFromHeaders(new Headers()), { country: null, region: null, city: null });
});

test("display helpers", () => {
  assert.equal(
    deviceLabel("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36"),
    "Chrome on Windows"
  );
  assert.equal(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"), "Safari on iOS");
  assert.equal(deviceLabel(null), null);
  assert.match(locationLabel({ city: "Pune", country: "IN" }), /^Pune, .*India$/);
  assert.equal(locationLabel({}), null);
  assert.equal(actionLabel("login"), "Signed in");
});
