-- =====================================================================
-- Admin panel: an activity log for organizer actions (sign-ins, events,
-- storage, sharing) with coarse location, plus "last seen" on profiles,
-- and one aggregate function for the admin overview.
-- Everything here is service-role only: browsers never read it directly.
-- =====================================================================

-- ---------------------------------------------------------------------
-- activity_log
-- ---------------------------------------------------------------------
create table public.activity_log (
  id          bigint generated always as identity primary key,
  user_id     uuid references public.profiles (id) on delete set null,
  action      text not null check (char_length(action) between 1 and 64),
  details     jsonb not null default '{}'::jsonb,
  -- Coarse location from the hosting platform's geo headers (never precise).
  country     text check (char_length(country) <= 2),
  region      text check (char_length(region) <= 120),
  city        text check (char_length(city) <= 120),
  -- Salted hash of the IP, never the raw address.
  ip_hash     text,
  user_agent  text check (char_length(user_agent) <= 400),
  -- Makes repeat logging of the same occurrence (e.g. one sign-in) a no-op.
  dedupe_key  text unique,
  created_at  timestamptz not null default now()
);

create index activity_log_created_idx on public.activity_log (created_at desc);
create index activity_log_user_created_idx on public.activity_log (user_id, created_at desc);
create index activity_log_action_created_idx on public.activity_log (action, created_at desc);

alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;

-- ---------------------------------------------------------------------
-- profiles: last seen time and coarse location
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists last_seen_at timestamptz,
  add column if not exists last_country text check (char_length(last_country) <= 2),
  add column if not exists last_city    text check (char_length(last_city) <= 120);

-- Users may still update their own name, but not the server-maintained columns.
-- (A column-level REVOKE cannot narrow a table-level grant, so re-grant by column.)
revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- admin_overview(): every number the admin overview needs, in one round trip.
-- ---------------------------------------------------------------------
create or replace function public.admin_overview(p_days integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with days as (
    select generate_series(
      (now() at time zone 'utc')::date - (greatest(p_days, 1) - 1),
      (now() at time zone 'utc')::date,
      interval '1 day'
    )::date as day
  ),
  files as (
    select
      count(*) filter (where upload_status = 'completed') as total,
      coalesce(sum(file_size_bytes) filter (where upload_status = 'completed'), 0) as bytes,
      count(*) filter (where upload_status = 'completed' and mime_type like 'image/%') as images,
      count(*) filter (where upload_status = 'completed' and mime_type like 'video/%') as videos,
      count(*) filter (where upload_status = 'failed') as failed,
      count(*) filter (where upload_status = 'completed' and completed_at > now() - interval '24 hours') as last_24h
    from public.uploaded_files
  )
  select jsonb_build_object(
    'users', jsonb_build_object(
      'total',        (select count(*) from auth.users),
      'confirmed',    (select count(*) from auth.users where email_confirmed_at is not null),
      'new_7d',       (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'active_24h',   (select count(*) from auth.users u left join public.profiles p on p.id = u.id
                        where greatest(u.last_sign_in_at, p.last_seen_at) > now() - interval '24 hours'),
      'active_7d',    (select count(*) from auth.users u left join public.profiles p on p.id = u.id
                        where greatest(u.last_sign_in_at, p.last_seen_at) > now() - interval '7 days'),
      'active_30d',   (select count(*) from auth.users u left join public.profiles p on p.id = u.id
                        where greatest(u.last_sign_in_at, p.last_seen_at) > now() - interval '30 days'),
      'with_storage', (select count(distinct user_id) from public.storage_connections)
    ),
    'events', jsonb_build_object(
      'total',   (select count(*) from public.events),
      'active',  (select count(*) from public.events
                   where status = 'active' and (expires_at is null or expires_at > now())),
      'new_7d',  (select count(*) from public.events where created_at > now() - interval '7 days'),
      'shared',  (select count(distinct event_id) from public.gallery_links where revoked_at is null)
    ),
    'files', (select jsonb_build_object(
      'total', total, 'bytes', bytes, 'images', images, 'videos', videos,
      'failed', failed, 'last_24h', last_24h) from files),
    'storage_providers', coalesce((
      select jsonb_agg(jsonb_build_object('provider', provider, 'count', n) order by n desc)
      from (select provider, count(*) as n from public.storage_connections group by provider) s
    ), '[]'::jsonb),
    'daily', (
      select jsonb_agg(jsonb_build_object(
        'day', d.day,
        'signups', (select count(*) from auth.users u
                     where (u.created_at at time zone 'utc')::date = d.day),
        'logins',  (select count(*) from public.activity_log a
                     where a.action = 'login' and (a.created_at at time zone 'utc')::date = d.day),
        'events',  (select count(*) from public.events e
                     where (e.created_at at time zone 'utc')::date = d.day),
        'uploads', (select count(*) from public.uploaded_files f
                     where f.upload_status = 'completed' and (f.completed_at at time zone 'utc')::date = d.day)
      ) order by d.day)
      from days d
    ),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object('country', country, 'city', city, 'users', users, 'visits', visits)
                       order by users desc, visits desc)
      from (
        select country, city, count(distinct user_id) as users, count(*) as visits
        from public.activity_log
        where created_at > now() - make_interval(days => greatest(p_days, 1)) and country is not null
        group by country, city
        order by users desc, visits desc
        limit 15
      ) l
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.admin_overview(integer) from public, anon, authenticated;
grant execute on function public.admin_overview(integer) to service_role;

-- ---------------------------------------------------------------------
-- admin_user_stats(): per-organizer event / file / storage totals.
-- ---------------------------------------------------------------------
create or replace function public.admin_user_stats()
returns table (user_id uuid, events bigint, files bigint, bytes bigint, connections bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id,
    (select count(*) from public.events e where e.user_id = p.id),
    coalesce(sum(s.file_count), 0)::bigint,
    coalesce(sum(s.total_bytes), 0)::bigint,
    (select count(*) from public.storage_connections c where c.user_id = p.id)
  from public.profiles p
  left join public.event_file_stats s on s.user_id = p.id
  group by p.id;
$$;

revoke all on function public.admin_user_stats() from public, anon, authenticated;
grant execute on function public.admin_user_stats() to service_role;
