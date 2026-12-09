import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { getEventForUser } from "@/lib/events/server";
import { getGalleryLinkForEvent, shapeOwnerLink } from "@/lib/gallery/server";
import { EventDetail } from "@/components/events/event-detail";

export const metadata = { title: "Event" };

export default async function EventPage({ params }) {
  const { id } = await params;
  const { user } = await getCurrentUser();
  // Independent lookups run in parallel (event ownership is still enforced by getEventForUser,
  // and the link is only ever rendered if the event was found).
  const [event, linkRow] = await Promise.all([
    getEventForUser(id, user.id),
    getGalleryLinkForEvent(id).catch(() => null), // a missing gallery table must never break the page
  ]);
  if (!event) notFound();
  const link = shapeOwnerLink(linkRow);
  return <EventDetail key={event.id} initialEvent={event} initialGalleryLink={link} />;
}
