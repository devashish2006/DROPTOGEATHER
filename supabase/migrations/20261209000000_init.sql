-- =====================================================================
-- DropTogether initial schema
-- Files live in each organizer's own Cloudflare R2 bucket. This database
-- stores only metadata: organizers, encrypted R2 credentials, events and
-- file records.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (char_length(full_name) <= 120),
  email       text,
  created_at  timestamptz not null default now()
);

-- Create a profile automatically for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for users who signed up before this migration ran.
insert into public.profiles (id, full_name, email)
select u.id, left(coalesce(u.raw_user_meta_data ->> 'full_name', ''), 120), u.email
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- storage_connections (one Cloudflare R2 connection per organizer)
-- ---------------------------------------------------------------------
create table public.storage_connections (
  id                            uuid primary key default gen_random_uuid(),
  user_id                       uuid not null unique references public.profiles (id) on delete cascade,
  provider                      text not null default 'cloudflare_r2' check (provider = 'cloudflare_r2'),
  account_id                    text not null check (account_id ~ '^[a-f0-9]{32}$'),
  bucket_name                   text not null check (bucket_name ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
  access_key_id                 text not null check (char_length(access_key_id) between 16 and 128),
  -- AES-256-GCM ciphertext ("v1:<iv>:<tag>:<data>"). The raw secret is never stored.
  encrypted_secret_access_key   text not null,
  is_verified                   boolean not null default false,
  last_verified_at              timestamptz,
  last_error                    text,
  created_at                    timestamptz not null default now(),
  updated_at                    timestamptz not null default now()
);

create trigger storage_connections_updated_at
  before update on public.storage_connections
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- events
-- ---------------------------------------------------------------------
create table public.events (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null references public.profiles (id) on delete cascade,
  storage_connection_id   uuid not null references public.storage_connections (id) on delete restrict,
  title                   text not null check (char_length(title) between 1 and 120),
  description             text check (char_length(description) <= 1000),
  slug                    text not null unique check (slug ~ '^[A-Za-z0-9]{10,32}$'),
  cover_image_key         text,
  status                  text not null default 'active' check (status in ('active', 'paused', 'archived')),
  max_storage_bytes       bigint not null default 10737418240 check (max_storage_bytes > 0),
  expires_at              timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index events_user_created_idx on public.events (user_id, created_at desc);
create index events_storage_connection_idx on public.events (storage_connection_id);

create trigger events_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- uploaded_files
-- ---------------------------------------------------------------------
create table public.uploaded_files (
  id                  uuid primary key default gen_random_uuid(),
  event_id            uuid not null references public.events (id) on delete cascade,
  original_filename   text not null check (char_length(original_filename) between 1 and 255),
  object_key          text not null unique,
  mime_type           text not null,
  file_size_bytes     bigint not null check (file_size_bytes >= 0),
  uploader_name       text check (char_length(uploader_name) <= 80),
  upload_status       text not null default 'pending' check (upload_status in ('pending', 'completed', 'failed')),
  uploader_ip_hash    text,
  completed_at        timestamptz,
  created_at          timestamptz not null default now()
);

create index uploaded_files_event_created_idx on public.uploaded_files (event_id, created_at desc);
create index uploaded_files_event_status_idx on public.uploaded_files (event_id, upload_status);
create index uploaded_files_pending_idx on public.uploaded_files (created_at) where upload_status = 'pending';

-- ---------------------------------------------------------------------
-- rate_limits (fixed-window counters, service role only)
-- ---------------------------------------------------------------------
create table public.rate_limits (
  bucket_key    text not null,
  window_start  timestamptz not null,
  hits          integer not null default 0,
  primary key (bucket_key, window_start)
);

create index rate_limits_window_idx on public.rate_limits (window_start);

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.storage_connections enable row level security;
alter table public.events enable row level security;
alter table public.uploaded_files enable row level security;
alter table public.rate_limits enable row level security;

-- profiles: a user can read and update only their own profile.
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- storage_connections: owner may read their connection metadata.
-- Writes go through server routes (which encrypt the secret) using the service role.
create policy "storage_connections_select_own" on public.storage_connections
  for select to authenticated using ((select auth.uid()) = user_id);

-- The encrypted secret is never readable by browser-facing roles, even for the owner.
revoke select on public.storage_connections from anon, authenticated;
grant select (id, user_id, provider, account_id, bucket_name, access_key_id, is_verified,
              last_verified_at, last_error, created_at, updated_at)
  on public.storage_connections to authenticated;
revoke insert, update, delete on public.storage_connections from anon, authenticated;

-- events: owners have full control over their own events. Anonymous users have no access;
-- the public upload page reads only safe fields via server-side code.
create policy "events_select_own" on public.events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "events_insert_own" on public.events
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.storage_connections sc
      where sc.id = storage_connection_id and sc.user_id = (select auth.uid())
    )
  );
create policy "events_update_own" on public.events
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.storage_connections sc
      where sc.id = storage_connection_id and sc.user_id = (select auth.uid())
    )
  );
create policy "events_delete_own" on public.events
  for delete to authenticated using ((select auth.uid()) = user_id);

-- uploaded_files: owners of the parent event may read and delete metadata.
-- Inserts and status changes happen only through verified server-side upload endpoints.
create policy "uploaded_files_select_owner" on public.uploaded_files
  for select to authenticated using (
    exists (select 1 from public.events e where e.id = event_id and e.user_id = (select auth.uid()))
  );
create policy "uploaded_files_delete_owner" on public.uploaded_files
  for delete to authenticated using (
    exists (select 1 from public.events e where e.id = event_id and e.user_id = (select auth.uid()))
  );
revoke insert, update on public.uploaded_files from anon, authenticated;
revoke all on public.rate_limits from anon, authenticated;

-- =====================================================================
-- Aggregate view for dashboards (respects RLS of the caller)
-- =====================================================================
create view public.event_file_stats
with (security_invoker = true)
as
select
  e.id as event_id,
  e.user_id,
  count(f.id) filter (where f.upload_status = 'completed')::bigint as file_count,
  coalesce(sum(f.file_size_bytes) filter (where f.upload_status = 'completed'), 0)::bigint as total_bytes,
  count(f.id) filter (where f.upload_status = 'completed' and f.mime_type like 'image/%')::bigint as image_count,
  count(f.id) filter (where f.upload_status = 'completed' and f.mime_type like 'video/%')::bigint as video_count,
  max(f.completed_at) as last_upload_at
from public.events e
left join public.uploaded_files f on f.event_id = e.id
group by e.id, e.user_id;

grant select on public.event_file_stats to authenticated;
revoke all on public.event_file_stats from anon;

-- =====================================================================
-- Server-side functions (service role only)
-- =====================================================================

-- Atomic fixed-window rate limiter. Returns true when the request is allowed.
create or replace function public.check_rate_limit(p_key text, p_window_seconds integer, p_max integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into public.rate_limits as rl (bucket_key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (bucket_key, window_start) do update set hits = rl.hits + 1
  returning hits into v_hits;

  -- Opportunistic cleanup of old windows.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  return v_hits <= p_max;
end;
$$;

-- Reserve an upload slot atomically: locks the event row so concurrent uploads cannot
-- exceed the storage quota, re-checks status and expiry, then inserts a pending record.
-- Pending reservations older than 2 hours no longer count against the quota.
create or replace function public.reserve_upload(
  p_event_id uuid,
  p_object_key text,
  p_original_filename text,
  p_mime_type text,
  p_size bigint,
  p_uploader_name text,
  p_ip_hash text,
  p_max_file_bytes bigint
)
returns table (file_id uuid, error_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events%rowtype;
  v_used bigint;
  v_id uuid;
begin
  select * into v_event from public.events where id = p_event_id for update;

  if not found then
    return query select null::uuid, 'EVENT_NOT_FOUND'::text; return;
  end if;
  if v_event.status <> 'active' then
    return query select null::uuid, ('EVENT_' || upper(v_event.status))::text; return;
  end if;
  if v_event.expires_at is not null and v_event.expires_at <= now() then
    return query select null::uuid, 'EVENT_EXPIRED'::text; return;
  end if;
  if p_size <= 0 or p_size > p_max_file_bytes then
    return query select null::uuid, 'FILE_TOO_LARGE'::text; return;
  end if;

  select coalesce(sum(file_size_bytes), 0) into v_used
  from public.uploaded_files
  where event_id = p_event_id
    and (upload_status = 'completed'
         or (upload_status = 'pending' and created_at > now() - interval '2 hours'));

  if v_used + p_size > v_event.max_storage_bytes then
    return query select null::uuid, 'QUOTA_EXCEEDED'::text; return;
  end if;

  insert into public.uploaded_files
    (event_id, original_filename, object_key, mime_type, file_size_bytes, uploader_name, upload_status, uploader_ip_hash)
  values
    (p_event_id, p_original_filename, p_object_key, p_mime_type, p_size, nullif(p_uploader_name, ''), 'pending', p_ip_hash)
  returning id into v_id;

  return query select v_id, null::text;
end;
$$;

-- Storage usage for one event (used by server routes).
create or replace function public.event_storage_usage(p_event_id uuid)
returns table (completed_bytes bigint, completed_count bigint)
language sql
security definer
set search_path = ''
stable
as $$
  select coalesce(sum(file_size_bytes), 0)::bigint, count(*)::bigint
  from public.uploaded_files
  where event_id = p_event_id and upload_status = 'completed';
$$;

revoke execute on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke execute on function public.reserve_upload(uuid, text, text, text, bigint, text, text, bigint) from public, anon, authenticated;
revoke execute on function public.event_storage_usage(uuid) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;
grant execute on function public.reserve_upload(uuid, text, text, text, bigint, text, text, bigint) to service_role;
grant execute on function public.event_storage_usage(uuid) to service_role;
