-- =====================================================================
-- Bring Your Own Storage: multiple storage connections per organizer,
-- across Supabase Storage, Cloudflare R2, Amazon S3 and Backblaze B2.
--
-- Existing Cloudflare R2 connections are migrated in place (their endpoint
-- is derived from the account id), so existing events keep working.
-- =====================================================================

-- ---------------------------------------------------------------------
-- storage_connections: new columns
-- ---------------------------------------------------------------------
alter table public.storage_connections
  add column if not exists name               text,
  add column if not exists endpoint           text,
  add column if not exists region             text,
  add column if not exists connection_status  text not null default 'pending';

-- Backfill from the R2-only schema.
update public.storage_connections
set endpoint = 'https://' || account_id || '.r2.cloudflarestorage.com'
where endpoint is null and account_id is not null;

update public.storage_connections
set region = 'auto'
where provider = 'cloudflare_r2' and region is null;

update public.storage_connections
set connection_status = case when is_verified then 'connected' else 'error' end;

update public.storage_connections
set name = 'Cloudflare R2'
where name is null;

-- ---------------------------------------------------------------------
-- storage_connections: drop R2-only constraints and columns
-- ---------------------------------------------------------------------
alter table public.storage_connections drop constraint if exists storage_connections_user_id_key;
alter table public.storage_connections drop constraint if exists storage_connections_provider_check;
alter table public.storage_connections drop constraint if exists storage_connections_account_id_check;
alter table public.storage_connections drop constraint if exists storage_connections_bucket_name_check;
alter table public.storage_connections drop constraint if exists storage_connections_access_key_id_check;

alter table public.storage_connections alter column provider drop default;
alter table public.storage_connections alter column access_key_id drop not null;
alter table public.storage_connections alter column name set not null;
alter table public.storage_connections alter column endpoint set not null;

alter table public.storage_connections drop column if exists account_id;
alter table public.storage_connections drop column if exists is_verified;

-- ---------------------------------------------------------------------
-- storage_connections: new constraints
-- ---------------------------------------------------------------------
alter table public.storage_connections
  add constraint storage_connections_provider_check
    check (provider in ('supabase', 'cloudflare_r2', 'amazon_s3', 'backblaze_b2')),
  add constraint storage_connections_name_check
    check (char_length(name) between 1 and 60),
  add constraint storage_connections_status_check
    check (connection_status in ('pending', 'connected', 'error')),
  -- Endpoints are always an https origin on the provider's official domain
  -- (validated in lib/storage/providers.js; this is a coarse backstop).
  add constraint storage_connections_endpoint_check
    check (endpoint ~ '^https://[a-z0-9.-]+$' and (
         (provider = 'cloudflare_r2' and endpoint ~ '\.r2\.cloudflarestorage\.com$')
      or (provider = 'amazon_s3'     and endpoint ~ '\.amazonaws\.com(\.cn)?$')
      or (provider = 'backblaze_b2'  and endpoint ~ '\.backblazeb2\.com$')
      or (provider = 'supabase'      and endpoint ~ '\.supabase\.co$')
    )),
  add constraint storage_connections_region_check
    check (region is null or region ~ '^[a-z0-9-]{2,32}$'),
  add constraint storage_connections_bucket_name_check
    check (char_length(bucket_name) between 1 and 100 and bucket_name ~ '^[A-Za-z0-9][A-Za-z0-9._-]*$'),
  -- S3-compatible providers need an access key id; Supabase uses only a secret key.
  add constraint storage_connections_access_key_id_check
    check (
      (provider = 'supabase' and access_key_id is null)
      or (provider <> 'supabase' and access_key_id ~ '^[A-Za-z0-9]{12,128}$')
    ),
  -- One connection per bucket per organizer.
  add constraint storage_connections_user_bucket_key unique (user_id, provider, endpoint, bucket_name),
  -- Lets events reference (id, user_id) so an event can only use its owner's connection.
  add constraint storage_connections_id_user_key unique (id, user_id);

create index if not exists storage_connections_user_created_idx
  on public.storage_connections (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- events: the selected connection must belong to the event's organizer
-- ---------------------------------------------------------------------
-- Replaces the single-column foreign key (a composite key also covers the id).
alter table public.events drop constraint if exists events_storage_connection_id_fkey;
alter table public.events
  add constraint events_storage_connection_owner_fkey
    foreign key (storage_connection_id, user_id)
    references public.storage_connections (id, user_id)
    on delete restrict;

-- ---------------------------------------------------------------------
-- Column privileges: browser-facing roles can never read the encrypted secret.
-- ---------------------------------------------------------------------
revoke select on public.storage_connections from anon, authenticated;
grant select (id, user_id, name, provider, endpoint, region, bucket_name, access_key_id,
              connection_status, last_verified_at, last_error, created_at, updated_at)
  on public.storage_connections to authenticated;
revoke insert, update, delete on public.storage_connections from anon, authenticated;
