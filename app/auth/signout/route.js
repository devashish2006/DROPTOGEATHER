import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSameOrigin } from "@/lib/security/request";
import { logActivity } from "@/lib/activity/server";

export const runtime = "nodejs";

export async function POST(request) {
  if (!isSameOrigin(request)) return new NextResponse("Forbidden", { status: 403 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) logActivity(request.headers, { userId: user.id, action: "logout" });
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
}
