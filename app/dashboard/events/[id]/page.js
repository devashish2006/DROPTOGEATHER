import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { getEventForUser } from "@/lib/events/server";
import { getGalleryLinkForEvent, shapeOwnerLink } from "@/lib/gallery/server";
import { EventDetail } from "@/components/events/event-detail";

export const metadata = { title: "Event" };

export default async function EventPage({ params }) {
  const { id } = await params;
  const { user } = await getCurrentUser();
  const event = await getEventForUser(id, user.id);
  if (!event) notFound();
  // Never let a missing gallery table/link break the event page itself.
  const link = shapeOwnerLink(await getGalleryLinkForEvent(event.id).catch(() => null));
  return <EventDetail key={event.id} initialEvent={event} initialGalleryLink={link} />;
}
