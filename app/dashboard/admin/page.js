import Link from "next/link";
import { formatDistanceToNowStrict, format } from "date-fns";
import { Activity, CalendarHeart, DatabaseZap, Globe2, HardDrive, Images, LogIn, MapPin, Users } from "lucide-react";
import { requireAdminPage } from "@/lib/admin/auth";
import { ACTIVITY_PAGE_SIZE, AdminSetupError, getAdminOverview, listActivity, listAdminUsers } from "@/lib/admin/server";
import { ACTIONS, actionLabel, deviceLabel, locationLabel } from "@/lib/admin/format";
import { formatBytes } from "@/lib/validation/files";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { DailyChart } from "@/components/admin/daily-chart";
import { cn } from "@/lib/utils/cn";

export const metadata = { title: "Admin", robots: { index: false } };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "users", label: "Users" },
  { id: "activity", label: "Activity" },
];

function ago(value) {
  return value ? `${formatDistanceToNowStrict(new Date(value))} ago` : "Never";
}

function href(params) {
  const sp = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== ""));
  const s = sp.toString();
  return `/dashboard/admin${s ? `?${s}` : ""}`;
}

function Stat({ label, value, hint, icon: Icon }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-ink-500">{label}</span>
        <Icon className="size-4 text-ink-400" aria-hidden="true" />
      </div>
      <div className="mt-3 text-3xl font-semibold tracking-tight text-ink-950">{value}</div>
      {hint && <p className="mt-1 text-xs text-ink-400">{hint}</p>}
    </Card>
  );
}

async function Overview() {
  const o = await getAdminOverview(30);
  const daily = o.daily || [];
  const sum = (k) => daily.reduce((n, d) => n + Number(d[k] || 0), 0);
  const providers = o.storage_providers || [];
  const providerTotal = providers.reduce((n, p) => n + Number(p.count), 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total users" value={o.users.total.toLocaleString()} hint={`${o.users.confirmed} confirmed · ${o.users.new_7d} new this week`} icon={Users} />
        <Stat label="Active today" value={o.users.active_24h.toLocaleString()} hint={`${o.users.active_7d} this week · ${o.users.active_30d} this month`} icon={Activity} />
        <Stat label="Events" value={o.events.total.toLocaleString()} hint={`${o.events.active} live · ${o.events.shared} with a public gallery`} icon={CalendarHeart} />
        <Stat label="Files collected" value={o.files.total.toLocaleString()} hint={`${o.files.images} photos · ${o.files.videos} videos · ${o.files.last_24h} today`} icon={Images} />
        <Stat label="Storage used" value={formatBytes(o.files.bytes)} hint="Verified uploads, all organizers" icon={HardDrive} />
        <Stat label="Users with storage" value={o.users.with_storage.toLocaleString()} hint={`${o.users.total ? Math.round((o.users.with_storage / o.users.total) * 100) : 0}% of users connected a bucket`} icon={HardDrive} />
        <Stat label="New events (7d)" value={o.events.new_7d.toLocaleString()} icon={CalendarHeart} />
        <Stat label="Failed uploads" value={o.files.failed.toLocaleString()} hint="All time" icon={Images} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <DailyChart title="Sign-ins" total={sum("logins")} data={daily} valueKey="logins" unit="sign-ins" />
        <DailyChart title="New users" total={sum("signups")} data={daily} valueKey="signups" unit="sign-ups" />
        <DailyChart title="Events created" total={sum("events")} data={daily} valueKey="events" unit="events" />
        <DailyChart title="Files uploaded" total={sum("uploads")} data={daily} valueKey="uploads" unit="files" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-semibold text-ink-950">
            <Globe2 className="size-4 text-ink-400" aria-hidden="true" /> Top locations
          </h3>
          <p className="mt-0.5 text-xs text-ink-400">Organizer activity in the last 30 days</p>
          {o.locations.length === 0 ? (
            <p className="mt-6 text-sm text-ink-500">
              No location data yet. Locations come from your host&apos;s geo headers (Vercel or Cloudflare), so they appear once the
              app is deployed there.
            </p>
          ) : (
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-400">
                  <th className="pb-2 font-medium">Location</th>
                  <th className="pb-2 text-right font-medium">Users</th>
                  <th className="pb-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {o.locations.map((l) => (
                  <tr key={`${l.country}-${l.city}`}>
                    <td className="py-2 text-ink-900">{locationLabel(l)}</td>
                    <td className="py-2 text-right tabular-nums">{l.users}</td>
                    <td className="py-2 text-right text-ink-500 tabular-nums">{l.visits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-semibold text-ink-950">
            <HardDrive className="size-4 text-ink-400" aria-hidden="true" /> Storage providers
          </h3>
          <p className="mt-0.5 text-xs text-ink-400">Connected buckets by provider</p>
          {providers.length === 0 ? (
            <p className="mt-6 text-sm text-ink-500">No storage connected yet.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-3">
              {providers.map((p) => (
                <li key={p.provider}>
                  <div className="flex justify-between text-sm">
                    <span className="text-ink-900">{p.provider.replace(/_/g, " ")}</span>
                    <span className="text-ink-500 tabular-nums">{p.count}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-zinc-100">
                    <div className="h-2 rounded-full bg-brand-500" style={{ width: `${(p.count / providerTotal) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

async function UsersTab({ q }) {
  const all = await listAdminUsers();
  const needle = (q || "").trim().toLowerCase();
  const users = needle ? all.filter((u) => `${u.email} ${u.name}`.toLowerCase().includes(needle)) : all;

  return (
    <div className="flex flex-col gap-4">
      <form className="flex gap-2" action="/dashboard/admin">
        <input type="hidden" name="tab" value="users" />
        <input
          name="q"
          defaultValue={q}
          placeholder="Search by email or name"
          className="h-10 w-full max-w-sm rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
        />
      </form>
      <p className="text-sm text-ink-500">
        {users.length.toLocaleString()} {users.length === 1 ? "user" : "users"}
        {needle && ` matching "${q}"`}
      </p>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-line bg-canvas text-left text-xs text-ink-500">
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Joined</th>
              <th className="px-4 py-3 font-medium">Last sign-in</th>
              <th className="px-4 py-3 font-medium">Last active</th>
              <th className="px-4 py-3 font-medium">Last location</th>
              <th className="px-4 py-3 text-right font-medium">Events</th>
              <th className="px-4 py-3 text-right font-medium">Files</th>
              <th className="px-4 py-3 text-right font-medium">Storage</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {users.map((u) => (
              <tr key={u.id} className="align-top hover:bg-canvas/60">
                <td className="px-4 py-3">
                  <div className="font-medium text-ink-950">{u.name || "—"}</div>
                  <div className="text-xs text-ink-500">{u.email}</div>
                  <div className="mt-1 flex gap-1">
                    {!u.confirmed && <Badge tone="amber">Unconfirmed</Badge>}
                    {u.connections === 0 && <Badge tone="zinc">No storage</Badge>}
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-ink-700" title={format(new Date(u.createdAt), "PPP p")}>
                  {format(new Date(u.createdAt), "MMM d, yyyy")}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-ink-700">{ago(u.lastSignInAt)}</td>
                <td className="px-4 py-3 whitespace-nowrap text-ink-700">{ago(u.lastActiveAt)}</td>
                <td className="px-4 py-3 text-ink-700">{locationLabel({ city: u.city, country: u.country }) || <span className="text-ink-400">Unknown</span>}</td>
                <td className="px-4 py-3 text-right tabular-nums">{u.events}</td>
                <td className="px-4 py-3 text-right tabular-nums">{u.files.toLocaleString()}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">{formatBytes(u.bytes)}</td>
                <td className="px-4 py-3 text-right">
                  <Link href={href({ tab: "activity", user: u.id })} className="text-xs font-medium whitespace-nowrap text-brand-600 hover:underline">
                    Activity
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

const actionIcon = { login: LogIn, logout: LogIn, event_created: CalendarHeart, event_deleted: CalendarHeart, gallery_shared: Images };

async function ActivityTab({ page, userId, action }) {
  const [{ rows, total }, users] = await Promise.all([listActivity({ page, userId, action }), listAdminUsers()]);
  const emailById = new Map(users.map((u) => [u.id, u.email]));
  const pages = Math.max(1, Math.ceil(total / ACTIVITY_PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={href({ tab: "activity", user: userId })}
          className={cn("rounded-full px-3 py-1 text-xs font-medium ring-1 ring-line", !action ? "bg-ink-950 text-white ring-ink-950" : "bg-white text-ink-700 hover:bg-canvas")}
        >
          All
        </Link>
        {ACTIONS.map((a) => (
          <Link
            key={a}
            href={href({ tab: "activity", user: userId, action: a })}
            className={cn("rounded-full px-3 py-1 text-xs font-medium ring-1 ring-line", action === a ? "bg-ink-950 text-white ring-ink-950" : "bg-white text-ink-700 hover:bg-canvas")}
          >
            {actionLabel(a)}
          </Link>
        ))}
      </div>
      {userId && (
        <p className="text-sm text-ink-500">
          Showing activity for <span className="font-medium text-ink-900">{emailById.get(userId) || userId}</span> ·{" "}
          <Link href={href({ tab: "activity", action })} className="text-brand-600 hover:underline">
            show everyone
          </Link>
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState icon={Activity} title="No activity yet" description="Sign-ins, events, storage and sharing actions will appear here." />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b border-line bg-canvas text-left text-xs text-ink-500">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Device</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => {
                const Icon = actionIcon[r.action] || Activity;
                const detail = r.details?.title || r.details?.bucket || null;
                return (
                  <tr key={r.id} className="align-top">
                    <td className="px-4 py-3 whitespace-nowrap text-ink-700" title={format(new Date(r.created_at), "PPP p")}>
                      {ago(r.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      {r.user_id ? (
                        <Link href={href({ tab: "activity", user: r.user_id })} className="text-ink-900 hover:text-brand-600">
                          {emailById.get(r.user_id) || "Deleted user"}
                        </Link>
                      ) : (
                        <span className="text-ink-400">Deleted user</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2 text-ink-900">
                        <Icon className="size-3.5 text-ink-400" aria-hidden="true" />
                        {actionLabel(r.action)}
                      </span>
                      {detail && <div className="mt-0.5 max-w-xs truncate pl-5.5 text-xs text-ink-500">{detail}</div>}
                    </td>
                    <td className="px-4 py-3 text-ink-700">
                      {locationLabel(r) ? (
                        <span className="flex items-center gap-1.5">
                          <MapPin className="size-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                          {locationLabel(r)}
                        </span>
                      ) : (
                        <span className="text-ink-400">Unknown</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-ink-700">{deviceLabel(r.user_agent) || <span className="text-ink-400">Unknown</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-ink-500">
            Page {page} of {pages} · {total.toLocaleString()} entries
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={href({ tab: "activity", user: userId, action, page: page - 1 })} className="rounded-lg border border-line bg-white px-3 py-1.5 hover:bg-canvas">
                Newer
              </Link>
            )}
            {page < pages && (
              <Link href={href({ tab: "activity", user: userId, action, page: page + 1 })} className="rounded-lg border border-line bg-white px-3 py-1.5 hover:bg-canvas">
                Older
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SetupNeeded() {
  return (
    <Card className="border-amber-200 bg-amber-50/60 p-6">
      <div className="flex items-start gap-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100">
          <DatabaseZap className="size-5 text-amber-700" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-semibold text-ink-950">Run the admin database migration</h2>
          <p className="mt-1 text-sm text-ink-700">
            The admin panel needs the tables and functions in{" "}
            <code className="rounded bg-white px-1.5 py-0.5 text-xs">supabase/migrations/20261212000000_admin_activity.sql</code>. Open
            Supabase → SQL Editor, paste that file&apos;s contents and run it (or run <code className="rounded bg-white px-1.5 py-0.5 text-xs">npx supabase db push</code>), then
            reload this page.
          </p>
        </div>
      </div>
    </Card>
  );
}

/** Renders a tab, or the setup notice when the migration is missing. */
async function Guarded({ children }) {
  try {
    return await children();
  } catch (e) {
    if (e instanceof AdminSetupError) return <SetupNeeded />;
    throw e;
  }
}

export default async function AdminPage({ searchParams }) {
  await requireAdminPage();
  const sp = await searchParams;
  const tab = TABS.some((t) => t.id === sp.tab) ? sp.tab : "overview";
  const page = Math.max(1, Number.parseInt(sp.page, 10) || 1);
  const userId = /^[0-9a-f-]{36}$/i.test(sp.user || "") ? sp.user : null;
  const action = ACTIONS.includes(sp.action) ? sp.action : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Admin" description="Users, activity and usage across DropTogether." />
      <nav aria-label="Admin sections" className="flex gap-1 border-b border-line">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={href({ tab: t.id === "overview" ? null : t.id })}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              tab === t.id ? "border-brand-600 text-ink-950" : "border-transparent text-ink-500 hover:text-ink-950"
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <Guarded>
        {() =>
          tab === "users"
            ? UsersTab({ q: typeof sp.q === "string" ? sp.q : "" })
            : tab === "activity"
              ? ActivityTab({ page, userId, action })
              : Overview()
        }
      </Guarded>
    </div>
  );
}

