"use client";

import { apiFetch, putWithProgress } from "./client";

/** Upload an event cover image: authorize -> PUT directly to the organizer's storage -> server verifies. */
export async function uploadCover(eventId, file) {
  const { key, upload } = await apiFetch(`/api/events/${eventId}/cover`, {
    method: "POST",
    body: { name: file.name, size: file.size, type: file.type },
  });
  await putWithProgress(upload.url, file, upload.headers);
  const { coverUrl } = await apiFetch(`/api/events/${eventId}/cover`, { method: "PUT", body: { key } });
  return coverUrl;
}
