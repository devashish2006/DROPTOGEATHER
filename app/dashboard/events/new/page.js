import { getCurrentUser } from "@/lib/supabase/server";
import { listConnectionsForUser } from "@/lib/storage/connections";
import { PageHeader } from "@/components/ui/primitives";
import { CreateEventWizard } from "@/components/events/create-event-wizard";

export const metadata = { title: "New event" };

export default async function NewEventPage() {
  const { user } = await getCurrentUser();
  const connections = await listConnectionsForUser(user.id);
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Create an event" description="Three quick steps to a shareable upload link." />
      <CreateEventWizard connections={connections} />
    </div>
  );
}
