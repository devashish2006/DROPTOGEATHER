import { ArrowRight, CalendarHeart, Database, HardDrive, Images, Plus, TriangleAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/supabase/server";
import { getDashboardTotals, listEventsForUser } from "@/lib/events/server";
import { listConnectionsForUser } from "@/lib/storage/connections";
import { formatBytes } from "@/lib/validation/files";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { EventCard } from "@/components/events/event-card";

export const metadata = { title: "Overview" };

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const { supabase, user } = await getCurrentUser();
  const [{ data: profile }, totals, events, connections] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    getDashboardTotals(user.id),
    listEventsForUser(user.id, { limit: 6 }),
    listConnectionsForUser(user.id).catch(() => []),
  ]);
  const hasConnections = connections.length > 0;
  const storageReady = connections.some((c) => c.isConnected);
  const broken = connections.filter((c) => c.status === "error");

  const firstName = (profile?.full_name || "").split(" ")[0];
  const stats = [
    { label: "Events", value: totals.totalEvents, icon: CalendarHeart },
    { label: "Files collected", value: totals.totalFiles.toLocaleString(), icon: Images },
    { label: "Storage used", value: formatBytes(totals.totalBytes), icon: HardDrive, hint: "Verified uploads, across all events" },
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`${greeting()}${firstName ? `, ${firstName}` : ""}`}
        description="Here's what's happening across your events."
        actions={
          <Button href="/dashboard/events/new">
            <Plus className="size-4" aria-hidden="true" /> Create event
          </Button>
        }
      />

      {(!storageReady || broken.length > 0) && (
        <Card className="flex flex-col gap-4 border-amber-200 bg-amber-50/60 p-5 sm:flex-row sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100">
            {hasConnections ? (
              <TriangleAlert className="size-5 text-amber-700" aria-hidden="true" />
            ) : (
              <Database className="size-5 text-amber-700" aria-hidden="true" />
            )}
          </div>
          <div className="flex-1">
            <h2 className="font-semibold text-ink-950">
              {!hasConnections
                ? "Connect your storage"
                : broken.length === 1
                  ? `${broken[0].name} needs attention`
                  : `${broken.length || connections.length} storage connections need attention`}
            </h2>
            <p className="mt-0.5 text-sm text-ink-700">
              {hasConnections
                ? "We couldn't verify your storage credentials. Uploads to events using it may fail until it's fixed."
                : "Files are stored in your own bucket: Supabase Storage, Cloudflare R2, Amazon S3 or Backblaze B2. Connect one to start creating events."}
            </p>
          </div>
          <Button href="/dashboard/storage" variant="secondary">
            {hasConnections ? "Fix connection" : "Connect storage"} <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label} className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-ink-500">{s.label}</span>
              <s.icon className="size-4 text-ink-400" aria-hidden="true" />
            </div>
            <div className="mt-3 text-3xl font-semibold tracking-tight text-ink-950">{s.value}</div>
            {s.hint && <p className="mt-1 text-xs text-ink-400">{s.hint}</p>}
          </Card>
        ))}
      </div>

      <section aria-labelledby="recent-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="recent-heading" className="text-lg font-semibold text-ink-950">
            Recent events
          </h2>
          {events.length > 0 && (
            <Button href="/dashboard/events" variant="ghost" size="sm">
              View all <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
        {events.length === 0 ? (
          <EmptyState
            icon={CalendarHeart}
            title="No events yet"
            description="Create your first event to get a shareable upload link and QR code for your guests."
            action={
              <Button href={storageReady ? "/dashboard/events/new" : "/dashboard/storage"}>
                {storageReady ? "Create your first event" : "Connect storage first"}
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {events.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
