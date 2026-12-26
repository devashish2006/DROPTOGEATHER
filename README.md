# DropTogether

**One link. Everyone's memories. Together.**

DropTogether lets an organizer create an event, share one link or QR code, and collect everyone's original photos and videos without asking guests to sign up. It is **Bring Your Own Storage (BYOS)**: every file goes **directly from the guest's browser into a private bucket the organizer owns**, on **Supabase Storage, Cloudflare R2, Amazon S3 or Backblaze B2**. DropTogether stores only metadata (events and file records) in its own Supabase PostgreSQL database. It never stores files itself.

---

## 1. Features

- **Organizer accounts** (Supabase Auth): sign up, log in, log out, password reset, protected dashboard
- **Bring your own storage**: Supabase Storage, Cloudflare R2, Amazon S3 and Backblaze B2. Organizers can connect **several buckets** (on any mix of providers) and choose one **per event**. Credentials are tested end-to-end before saving, the secret is encrypted with AES-256-GCM, and a **browser upload check** confirms CORS from the organizer's own browser
- **Storage settings page**: provider picker, provider-specific fields and setup guides, connection status, re-test, edit/replace keys, disconnect
- **Events** with title, description, cover image, expiry date, storage quota, and status (active / paused / archived)
- **Unguessable public links** (14-char random slug, ~81 bits) and a **QR code** (copy, download PNG, Web Share)
- **Public upload page** `/upload/[slug]`: no login, drag & drop, multi-file, camera capture on mobile, per-file progress, retry
- **Direct-to-bucket uploads** with short-lived signed PUT URLs, plus **server-side verification** of each object's real size and file signature
- **Public gallery link** per event (separate from the upload link): anyone with it can browse a responsive masonry gallery, play videos and download **original** files (single or ZIP) without an account. Owners can pause/re-enable, set an expiry, turn downloads off, revoke and regenerate the link, and share it by link or QR code
- **Gallery**: masonry grid, photo/video filter, lightbox, uploader name, date and size, single download, multi-select, **streaming ZIP download**, and bulk delete (removes stored objects *and* records)
- **Abuse protection**: database-backed rate limits, per-file size limit, MIME allow-list, magic-byte sniffing, atomic quota reservation, and expiry/pause checks

## 2. Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 16 (App Router, JavaScript), Tailwind CSS 4, lucide-react, sonner, react-hook-form, date-fns, qrcode |
| Backend | Next.js Route Handlers (Node.js runtime), Zod validation |
| Storage | Organizer's choice, behind one adapter interface (`lib/storage`): Cloudflare R2, Amazon S3 and Backblaze B2 via AWS SDK v3 (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`); Supabase Storage via its native Storage API (`@supabase/supabase-js`) |
| Database / Auth | Supabase PostgreSQL + Supabase Auth, Row Level Security |
| ZIP | `archiver` (streamed, no recompression) |
| Deploy | Vercel + Supabase (app) + the organizers' own storage |

## 3. Project structure

```
app/
  (marketing)/page.js            Landing page
  (auth)/login|signup|forgot-password|reset-password
  auth/callback, auth/signout    Email-link + sign-out handlers
  dashboard/                     Overview (stats, recent events)
  dashboard/events/              List, /new wizard, /[id] detail + gallery
  dashboard/storage/             Storage connections: provider picker, setup guides, CORS, status
  upload/[slug]/                 Public upload page (no login)
  api/storage/                   GET list / POST create, [id] GET/PATCH/DELETE,
                                 [id]/browser-check (CORS probe), POST /test
  api/events/                    CRUD, cover, files, download, zip, [id]/sharing (gallery link)
  api/gallery/[token]/           PUBLIC: files, files/[fileId]/download, zip (link re-checked on every call)
  gallery/[token]/               Public event gallery page (no login)
  api/uploads/                   init (authorize) and complete (verify)
components/  ui/ landing/ auth/ dashboard/ events/ upload/ storage/ (provider logos, setup guides)
hooks/       use-share.js
lib/
  storage/     base.js (StorageProvider interface), s3-compatible.js, cloudflare-r2.js,
               amazon-s3.js, backblaze-b2.js, supabase.js, index.js (factory),
               providers.js (catalogue + input/endpoint validation, browser-safe),
               connections.js (ownership-checked credential loading), verify.js, errors.js
  security/    encryption.js (AES-256-GCM, HMAC tokens), ids.js, rate-limit.js, request.js
  supabase/    client.js, server.js, admin.js, proxy.js
  validation/  schemas.js (Zod), files.js (types, magic bytes)
  events/      server.js (queries), zip.js (shared streaming ZIP)
  gallery/     server.js (token generation, link resolution, public-request authorization)
  utils/
proxy.js                         Session refresh + page guards (Next 16 "proxy", formerly middleware)
supabase/migrations/             SQL schema, RLS, functions
tests/                           Unit tests (node:test)
```

## 4. Local setup

Requirements: **Node.js 22.15+** and a Supabase project for the app itself. To try uploads you also need a bucket on one of the supported providers (a second Supabase project works).

```bash
npm install
cp .env.example .env.local     # then fill in values (see §9)
npm run gen:key                # prints a value for STORAGE_ENCRYPTION_KEY
```

## 5. Supabase setup

1. Create a project at <https://supabase.com/dashboard>.
2. **Project Settings → API**: copy the *Project URL* → `NEXT_PUBLIC_SUPABASE_URL`, the *anon public* key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and the *service_role* key → `SUPABASE_SERVICE_ROLE_KEY` (server-only, never expose it).
3. **Authentication → URL Configuration**:
   - *Site URL*: `http://localhost:3000` (and later your production URL)
   - *Redirect URLs*: add `http://localhost:3000/auth/callback` and `https://YOUR-DOMAIN/auth/callback`
4. **Authentication → Providers → Email**: enabled. With *Confirm email* on, users verify via the link, which lands on `/auth/callback`. With it off, sign-up logs in immediately.

## 6. Database migration

The schema lives in `supabase/migrations/`. Apply the files **in order** with **either** method:

- **SQL editor**: open *SQL Editor* in the Supabase dashboard, then paste and run each file's contents, oldest first.
- **Supabase CLI**:
  ```bash
  npx supabase login
  npx supabase link --project-ref YOUR_PROJECT_REF
  npx supabase db push
  ```

`20261209000000_init.sql` creates `profiles`, `storage_connections`, `events`, `uploaded_files`, `rate_limits`, the `event_file_stats` view, RLS policies, a trigger that creates a profile per new user, and three service-role-only functions: `check_rate_limit`, `reserve_upload` (atomic quota reservation with row locking) and `event_storage_usage`.

`20261212000000_admin_activity.sql` adds the admin panel's data: an `activity_log` table (sign-ins, sign-outs, event, storage and sharing actions, each with coarse location from the host's geo headers, a hashed IP and the user agent), `last_seen_at` / `last_country` / `last_city` on `profiles`, and two service-role-only functions, `admin_overview` and `admin_user_stats`. Location is filled in only where the host sends geo headers (Vercel's `x-vercel-ip-*` or Cloudflare's `cf-ip*`); locally it shows as Unknown.

`20261210000000_multi_provider_storage.sql` turns `storage_connections` into a multi-provider, multi-connection table:

| Column | Notes |
| --- | --- |
| `user_id` | owner; **no longer unique**, so an organizer can have many connections |
| `name` | label shown in the UI |
| `provider` | `supabase`, `cloudflare_r2`, `amazon_s3` or `backblaze_b2` |
| `endpoint` | https origin, restricted per provider (`*.r2.cloudflarestorage.com`, `*.amazonaws.com`, `*.backblazeb2.com`, `*.supabase.co`) |
| `region` | `auto` for R2, the AWS/B2 region, `null` for Supabase |
| `bucket_name` | |
| `access_key_id` | S3-compatible providers only (`null` for Supabase) |
| `encrypted_secret_access_key` | AES-256-GCM ciphertext; not readable by `anon`/`authenticated` |
| `connection_status` | `pending`, `connected` or `error`, plus `last_verified_at` and `last_error` |
| `created_at`, `updated_at` | |

It also adds `unique (user_id, provider, endpoint, bucket_name)` and replaces the event foreign key with a composite `events (storage_connection_id, user_id) → storage_connections (id, user_id)`, so an event can only ever reference **its own organizer's** connection. A connection that events use can't be deleted (`on delete restrict`).

`20261211000000_public_gallery_links.sql` adds the `gallery_links` table for public galleries:

| Column | Notes |
| --- | --- |
| `event_id` | the one event the link opens (cascades on event delete) |
| `token` | unique random public token, 32 chars from a 57-symbol alphabet (~187 bits) |
| `is_enabled` | owner switch; `false` = paused/disabled, reversible |
| `allow_downloads` | whether visitors may download originals (single files and ZIP) |
| `expires_at` | optional expiry |
| `revoked_at` | set on revoke; a revoked link is permanent. Regenerating creates a new row |
| `created_at`, `updated_at` | |

A partial unique index allows one live (non-revoked) link per event. RLS lets owners read their events' links; all writes and all public access go through server routes using the service role.

**Upgrading an existing R2-only install:** the migration converts existing rows in place. `account_id` becomes `endpoint = https://<account_id>.r2.cloudflarestorage.com` and `is_verified` becomes `connection_status`, so existing events keep working unchanged. Rename `R2_ENCRYPTION_KEY` to `STORAGE_ENCRYPTION_KEY` when convenient (the old name is still read as a fallback).

## 7. Storage providers (for organizers)

Organizers connect storage in **Dashboard → Storage → Add storage**: they pick a provider, fill in its fields (the page shows a step-by-step guide for each), click **Test connection**, then **Connect**. They can add several connections and choose one when creating each event. Afterwards, **Check browser uploads** on the connection card makes a real upload from their browser to confirm CORS.

Every connection is tested before it is saved. S3-compatible providers run HeadBucket → PutObject (a tiny probe under `.droptogether/`) → HeadObject → ranged GetObject → DeleteObject. Supabase checks that the bucket exists and is **private**, then runs upload → info → sign → remove. Together these prove read, write and delete access to exactly this bucket.

| Provider | Fields | Protocol | CORS |
| --- | --- | --- | --- |
| Supabase Storage | Project URL, bucket, secret key (`sb_secret_…` or legacy `service_role`) | Native Storage API: signed upload URLs (valid 2 h, fixed by Supabase, no overwrite) and signed download URLs | Not needed |
| Cloudflare R2 | S3 API endpoint (or Account ID), bucket, Access Key ID, Secret | S3 (AWS SDK v3), region `auto`, path-style | Required |
| Amazon S3 | Region, endpoint (optional, defaults to `https://s3.<region>.amazonaws.com`), bucket, Access Key ID, Secret | S3 (AWS SDK v3), virtual-hosted (path-style for dotted bucket names) | Required |
| Backblaze B2 | S3 endpoint (`https://s3.<region>.backblazeb2.com`), region (optional), bucket, keyID, applicationKey | S3 (AWS SDK v3), path-style | Required |

### Supabase Storage
1. Preferably use a **separate Supabase project only for storage**: its secret key has full access to that project.
2. **Storage → New bucket**, keep *Public bucket* **off** (public buckets are rejected). If you set a file size limit, make it ≥ 5 GB. Supabase's Free plan caps files at 50 MB.
3. Copy the **Project URL** (*Project Settings → Data API*) and a **secret key** (*Project Settings → API Keys*; `sb_secret_…`, or the legacy `service_role` JWT). Anon/publishable keys are rejected with a clear message.

### Cloudflare R2
1. **R2 Object Storage → Create bucket**, leave public access disabled.
2. **Manage API tokens → Create API token**: permission **Object Read & Write**, **only this bucket**. Copy the **Access Key ID** and **Secret Access Key**.
3. Endpoint: bucket **Settings → S3 API**, i.e. `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` (EU/FedRAMP jurisdiction endpoints are accepted). Pasting the 32-character Account ID also works.

### Amazon S3
1. **S3 → Create bucket**, keep **Block all public access** on, and note the region.
2. **IAM → Users → Create user**, with this inline policy:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": ["arn:aws:s3:::YOUR-BUCKET"] },
       { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], "Resource": ["arn:aws:s3:::YOUR-BUCKET/*"] }
     ]
   }
   ```
3. **Security credentials → Create access key** (*Application running outside AWS*).

### Backblaze B2
1. **Buckets → Create a Bucket**, *Files in Bucket*: **Private**. Note its **Endpoint** (e.g. `s3.us-west-004.backblazeb2.com`).
2. **Application Keys → Add a New Application Key**: only this bucket, **Read and Write**. Copy **keyID** and **applicationKey**. The master key does not work with the S3 API.

## 7b. Public galleries

Open an event in the dashboard and use **Public gallery**:

- **Create gallery link** makes a separate, unguessable link (`/gallery/<token>`) with its own QR code. It is independent of the upload link: guests who can upload don't automatically get the gallery.
- **Sharing enabled** pauses and re-enables the link. A paused link shows visitors a "paused" message.
- **Link expires** sets an optional date and time. Expired links stop working at that moment.
- **Allow downloads** switches between view-only and original downloads.
- **Revoke link** kills the link permanently. **Regenerate link** revokes the old token and issues a new one.

Visitors can browse a masonry gallery (photos and videos, filterable), open a lightbox with video playback (swipe on mobile), download one file, select several and download a ZIP, or download everything.

**Original quality:** previews are served straight from the original object (nothing is resized or re-encoded, and no copy is made). Single downloads redirect to a 5-minute signed URL with `Content-Disposition: attachment` and the original filename. ZIPs stream the original bytes (entries are *stored*, not recompressed) with original filenames; duplicates become `name (2).ext`. HEIC files may not preview in every browser but download unchanged.

**Works with every provider:** all file access goes through the same storage adapter (`generateDownloadUrl`, `getFileStream`) using the event's own connection.

## 8. CORS configuration (R2, S3, B2)

Guests' browsers upload directly to the bucket, so it must allow the app's origin. The Storage page shows each policy pre-filled with your URL and a copy button.

**Cloudflare R2** (*bucket → Settings → CORS Policy*) and **Amazon S3** (*bucket → Permissions → CORS*):

```json
[
  {
    "AllowedOrigins": ["https://YOUR-DOMAIN", "http://localhost:3000"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

**Backblaze B2**: bucket → *CORS Rules* → *Share everything in this bucket with this one origin*, applied to the **S3 Compatible API**. For several origins, use the B2 CLI:

```bash
b2 bucket update --cors-rules '[{"corsRuleName":"droptogether","allowedOrigins":["https://YOUR-DOMAIN","http://localhost:3000"],"allowedOperations":["s3_put","s3_get","s3_head"],"allowedHeaders":["content-type"],"exposeHeaders":["etag"],"maxAgeSeconds":3600}]' YOUR-BUCKET allPrivate
```

**Supabase Storage** needs no CORS setup.

Without CORS, uploads fail in the browser with a network error even though *Test connection* succeeds, because that test runs server-side. Use **Check browser uploads** to verify.

## 9. Environment variables

| Variable | Where used | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | anon public key (RLS applies) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | bypasses RLS; used only after explicit ownership checks or for the public upload flow |
| `STORAGE_ENCRYPTION_KEY` | **server only** | 32 random bytes, base64 or 64-char hex; encrypts every provider's secret. Generate: `npm run gen:key`. Falls back to the old name `R2_ENCRYPTION_KEY` |
| `NEXT_PUBLIC_APP_URL` | links, QR, metadata | e.g. `https://droptogether.example.com` (no trailing slash) |
| `MAX_UPLOAD_MB` | server (optional) | per-file limit, default `5120` (5 GB, the maximum) |
| `ADMIN_EMAILS` | server (optional) | comma-separated emails allowed into the admin panel at `/dashboard/admin`; the email must be confirmed. Defaults to the project owner |

`.env.local` is git-ignored. **Never commit it.** Changing `STORAGE_ENCRYPTION_KEY` makes saved storage secrets undecryptable, and organizers would have to re-enter them, so store the key in a secrets manager.

The organizers' storage credentials are **not** environment variables: each organizer enters their own in the app, and they are stored encrypted per connection. DropTogether's own Supabase (auth + database) is configured only by the variables above and is independent of whichever storage an organizer picks.

## 10. Local development

```bash
npm run dev          # http://localhost:3000
npm run lint
npm test             # unit tests: encryption, tokens, slugs, file sniffing, presigning, validation
npm run build
```

> **Windows with Smart App Control:** if `next dev/build` fails with *"An Application Control policy has blocked this file … next-swc.win32-x64-msvc.node"*, Windows is blocking Next's native compiler. Use the WebAssembly fallback (slower, uses webpack):
> ```bash
> npm run dev:wasm
> npm run build:wasm
> ```

## 11. Vercel deployment

1. Push the repository to GitHub/GitLab and **Import** it in Vercel (framework preset: Next.js).
2. Add all environment variables from §9 (Production + Preview). Set `NEXT_PUBLIC_APP_URL` to the deployed URL.
3. Deploy. Then:
   - add `https://YOUR-DOMAIN/auth/callback` to Supabase *Redirect URLs* and set the *Site URL*;
   - add `https://YOUR-DOMAIN` to each organizer bucket's CORS rules (R2, S3, B2).
4. ZIP downloads run up to `maxDuration = 300` seconds. Very large archives may need a plan that allows long function durations; select fewer files otherwise.

## 12. Security considerations

- **No central file storage**: files go browser → organizer's bucket via signed PUT URLs. Nothing is proxied through DropTogether servers except ZIP streams for the authenticated owner.
- **Secrets stay server-side**: storage secrets are encrypted with **AES-256-GCM** (random 96-bit IV, auth tag) with the owner's user id bound as AAD, so a ciphertext copied to another row won't decrypt. The key exists only in `STORAGE_ENCRYPTION_KEY`. Secrets are never returned by any API (only a masked key id), never logged, and the encrypted column is not `SELECT`-able by the `anon`/`authenticated` roles. Provider instances keep the secret in a private class field.
- **Ownership on every operation**: every organizer API calls `supabase.auth.getUser()` (verified with the Auth server). Credentials are only ever loaded with `id = <connection> AND user_id = <caller>`, and events load the connection they reference, scoped to the event's owner. The composite foreign key makes it impossible for an event to point at another organizer's connection. Another organizer's ids return 404. State-changing requests also require a same-origin `Origin` header. RLS protects all tables as defense in depth.
- **No SSRF via endpoints**: organizer-entered endpoints must be `https` on the provider's official domain (`*.r2.cloudflarestorage.com`, `*.amazonaws.com`, `*.backblazeb2.com`, `*.supabase.co`), with no credentials or custom ports. This is enforced in code and by a database check constraint.
- **Private buckets, short-lived URLs**: views and downloads use signed GET URLs that expire after 5–60 minutes and are generated only after ownership checks. Supabase buckets that are public are rejected.
- **Anonymous uploaders** can only obtain upload URLs for **new random keys** (`events/<eventId>/uploads/YYYY/MM/<uuid>.<ext>`). They can't list, read, overwrite chosen keys or delete anything, and user filenames are never used as keys. S3 URLs are valid 15 minutes; Supabase signed upload URLs are valid 2 hours (a fixed Supabase limit) and can't overwrite.
- **Upload verification** (`/api/uploads/complete`): requires an HMAC token bound to the file id, then reads the object's metadata (must exist, match the reserved size, be ≤ the limit) and its first 64 bytes to detect the real type (JPEG/PNG/WEBP/HEIC/MP4/MOV). Anything else is deleted from the bucket and marked failed.
- **Public gallery links**: a link opens only its own event (every query is scoped to the link's `event_id`; file ids from other events are ignored). The link's state (revoked / paused / expired) and download permission are re-checked in the database on **every** request, and nothing about that decision is cached or embedded in a URL, so revoking, pausing or expiring cuts access on the visitor's next request. Visitors only ever receive short-lived signed URLs to single objects (20-minute previews, 5-minute downloads); storage keys, uploader names, IP hashes and credentials are never in a public response. Public endpoints are rate limited per visitor IP and per link (ZIPs most strictly), with the token hashed before it is used as a limiter key, and the page sets `noindex` and `no-referrer`. A ZIP already streaming when a link is revoked is allowed to finish; every new request is refused.
- **Quotas & limits**: `reserve_upload` locks the event row, re-checks status/expiry and reserves quota atomically, so concurrent uploads can't exceed it. Abandoned reservations expire after 2 hours and their objects are cleaned up. Rate limits are database-backed (work on serverless) and fail closed.
- **Least privilege**: R2 tokens scoped to one bucket with *Object Read & Write*; an S3 IAM policy limited to one bucket; B2 application keys limited to one bucket; a dedicated Supabase project for storage.
- **Changing providers safely**: each event keeps the connection it was created with. A connection's bucket/endpoint can't be changed, and it can't be deleted, while events use it (only its keys can be rotated), so switching providers for new events never breaks old ones.
- Security headers: `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, HSTS, restrictive `Permissions-Policy`.

## Testing with real credentials (checklist)

Unit tests (`npm test`) cover cryptography, validation, endpoint allow-lists, presigning for R2/S3/B2, error mapping and the prefix guard offline. The full flow needs DropTogether's Supabase project plus at least one real bucket:

1. Sign up → confirm email → you land on **Storage**.
2. Pick a provider and enter its credentials → **Test connection** (try a wrong secret first: you should see a clear error, e.g. *"Secret Access Key does not match"*) → **Connect**.
3. For R2/S3/B2, add the CORS policy, then click **Check browser uploads** on the connection card.
4. Add a second connection on a different provider.
5. **Create event** → choose a connection → success screen shows link + QR → open the upload page in a private window.
6. Upload a JPG, a HEIC, an MP4; watch progress. Files appear in the gallery and as objects under `events/<id>/uploads/` in the chosen bucket.
7. Create another event on the other connection and upload again. Each event's files land in its own bucket, and the event page shows which one.
8. Try a `.txt` renamed to `.jpg`: it's rejected after upload and removed from the bucket.
9. Open an object's unsigned URL: access is denied, because the bucket is private.
10. Try **Disconnect** on a connection that events use: it's refused. Edit it and change the bucket: refused. Replace only the keys: works.
11. **Pause** the event: the upload page shows *paused* and `/api/uploads/init` returns 403.
12. Select files → **ZIP**, then **Delete**: objects disappear from the bucket and rows from `uploaded_files`.
13. Open the event → **Public gallery** → **Create gallery link**. Open it in a private window: photos and videos appear, videos play, and single downloads and **Download all** return the original bytes and filenames (compare checksums with the files you uploaded).
14. **Pause** sharing: the open page and API calls now show "paused". Re-enable it. Set an expiry a few minutes ahead and watch it expire. **Revoke**, then confirm the old URL is dead and **Generate new link** gives a different one.
15. Turn **Allow downloads** off: download buttons disappear and `/api/gallery/<token>/zip` returns 403.
16. Sign in as a second organizer and open the first organizer's `/dashboard/events/<id>` or `/api/storage/<connectionId>` or `/api/events/<id>/sharing`: you get 404.
