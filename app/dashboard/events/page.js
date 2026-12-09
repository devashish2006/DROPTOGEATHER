import { CalendarHeart, Plus } from "lucide-react";
import { getCurrentUser } from "@/lib/supabase/server";
import { listEventsForUser } from "@/lib/events/server";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/primitives";
import { EventCard } from "@/components/events/event-card";

export const metadata = { title: "Events" };

export default async function EventsPage() {
  const { user } = await getCurrentUser();
  const events = await listEventsForUser(user.id);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Events"
        description="Every event has its own private upload link, QR code and gallery."
        actions={
          <Button href="/dashboard/events/new">
            <Plus className="size-4" aria-hidden="true" /> Create event
          </Button>
        }
      />
      {events.length === 0 ? (
        <EmptyState
          icon={CalendarHeart}
          title="Create your first event"
          description="A wedding, a fest, a hackathon, a trip: give it a name and share the link."
          action={<Button href="/dashboard/events/new">Create event</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {events.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </div>
      )}
    </div>
  );
}
