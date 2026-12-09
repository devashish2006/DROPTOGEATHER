import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Pages only: skip static assets, images, and API routes (which authorize themselves).
    "/((?!api|_next/static|_next/image|favicon.ico|upload/|gallery/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
