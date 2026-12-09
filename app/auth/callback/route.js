import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/** Only allow relative, same-site redirects after auth. */
function safeNext(value) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/dashboard";
  return value;
}

/**
 * Handles links from Supabase auth emails (sign-up confirmation, password recovery).
 * Supports both PKCE (?code=) and token-hash (?token_hash=&type=) link formats.
 */
export async function GET(request) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  const supabase = await createClient();
  let error = null;

  if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else if (tokenHash && type) {
    ({ error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type }));
  } else {
    error = new Error("Missing auth parameters");
  }

  if (error) {
    const fail = new URL("/login", url.origin);
    fail.searchParams.set("error", "That link is invalid or has expired. Please try again.");
    return NextResponse.redirect(fail);
  }

  const destination = type === "recovery" ? "/reset-password" : next;
  return NextResponse.redirect(new URL(destination, url.origin));
}
