-- =====================================================================
-- Public event galleries: a separate, revocable link per event.
-- The link only grants read access to ONE event's completed files, through
-- server routes that re-check the link on every request. Files are never
-- copied or moved; they are served from the organizer's own storage.
-- =====================================================================

create table public.gallery_links (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events (id) on delete cascade,
  -- Random, unguessable public token (32 chars from a 57-symbol alphabet, ~187 bits).
  token            text not null unique check (token ~ '^[A-Za-z0-9]{24,64}$'),
  -- Owner switch: false = temporarily paused/disabled, true = reachable.
  is_enabled       boolean not null default true,
  -- Whether visitors may download originals (single files and ZIP).
  allow_downloads  boolean not null default true,
  expires_at       timestamptz,
  -- Set when the owner revokes the link. A revoked link never works again.
  revoked_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- At most one live (non-revoked) link per event. Revoked rows are kept as history.
create unique index gallery_links_one_live_per_event
  on public.gallery_links (event_id)
  where revoked_at is null;

create index gallery_links_event_created_idx on public.gallery_links (event_id, created_at desc);

create trigger gallery_links_updated_at
  before update on public.gallery_links
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Row Level Security: owners can read their events' links; every write
-- (and all public access) goes through server routes using the service role.
-- ---------------------------------------------------------------------
alter table public.gallery_links enable row level security;

create policy "gallery_links_select_owner" on public.gallery_links
  for select to authenticated using (
    exists (select 1 from public.events e where e.id = event_id and e.user_id = (select auth.uid()))
  );

revoke all on public.gallery_links from anon;
revoke insert, update, delete on public.gallery_links from authenticated;
