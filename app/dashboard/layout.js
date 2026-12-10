import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { listConnectionsForUser } from "@/lib/storage/connections";
import { DashboardShell } from "@/components/dashboard/shell";
import { trackSession } from "@/lib/activity/server";
import { isAdmin } from "@/lib/admin/auth";

export const metadata = { title: "Dashboard" };

export default async function DashboardLayout({ children }) {
  const { supabase, user } = await getCurrentUser();
  if (!user) redirect("/login");
  trackSession(await headers(), user);

  const [{ data: profile }, connections] = await Promise.all([
    supabase.from("profiles").select("full_name, email").eq("id", user.id).maybeSingle(),
    listConnectionsForUser(user.id).catch(() => []),
  ]);

  return (
    <DashboardShell
      user={{ name: profile?.full_name || user.user_metadata?.full_name || "", email: profile?.email || user.email }}
      storageOk={connections.some((c) => c.isConnected)}
      isAdmin={isAdmin(user)}
    >
      {children}
    </DashboardShell>
  );
}
