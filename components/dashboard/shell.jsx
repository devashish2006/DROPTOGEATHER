"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarHeart, Database, LayoutGrid, LogOut, Menu, Plus, ShieldCheck, X } from "lucide-react";
import { Logo } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";

const nav = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid, exact: true },
  { href: "/dashboard/events", label: "Events", icon: CalendarHeart },
  { href: "/dashboard/storage", label: "Storage", icon: Database },
];

const adminNav = { href: "/dashboard/admin", label: "Admin", icon: ShieldCheck };

function NavLinks({ pathname, storageOk, isAdmin, onNavigate }) {
  const items = isAdmin ? [...nav, adminNav] : nav;
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                active ? "bg-white font-medium text-ink-950 shadow-soft ring-1 ring-line" : "text-ink-500 hover:bg-white/70 hover:text-ink-950"
              )}
            >
              <item.icon className={cn("size-4", active ? "text-brand-600" : "")} aria-hidden="true" />
              {item.label}
              {item.href === "/dashboard/storage" && !storageOk && (
                <span className="ml-auto size-2 rounded-full bg-amber-500" aria-label="Storage needs attention" />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function UserBlock({ name, email }) {
  const initials = (name || email || "?")
    .split(/[\s@]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join("");
  return (
    <div className="flex items-center gap-3 rounded-xl p-2">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">
        {initials}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-ink-950">{name || "Organizer"}</div>
        <div className="truncate text-xs text-ink-500">{email}</div>
      </div>
      <form action="/auth/signout" method="post">
        <button
          type="submit"
          className="flex size-8 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-zinc-100 hover:text-ink-950"
          aria-label="Sign out"
          title="Sign out"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

export function DashboardShell({ user, storageOk, isAdmin = false, children }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const sidebar = (onNavigate) => (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link href="/dashboard" onClick={onNavigate} className="px-2 pt-1">
        <Logo />
      </Link>
      <Button href="/dashboard/events/new" onClick={onNavigate} className="w-full">
        <Plus className="size-4" aria-hidden="true" /> New event
      </Button>
      <nav aria-label="Dashboard">
        <NavLinks pathname={pathname} storageOk={storageOk} isAdmin={isAdmin} onNavigate={onNavigate} />
      </nav>
      <div className="mt-auto border-t border-line pt-3">
        <UserBlock name={user.name} email={user.email} />
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-canvas">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-line bg-canvas lg:block">{sidebar()}</aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-white/85 px-4 backdrop-blur-xl lg:hidden">
        <Link href="/dashboard">
          <Logo />
        </Link>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex size-10 items-center justify-center rounded-xl text-ink-700 hover:bg-zinc-100"
          aria-label="Open menu"
          aria-expanded={open}
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-ink-950/40" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 animate-fade-up bg-canvas shadow-lift">
            <button
              onClick={() => setOpen(false)}
              className="absolute top-4 right-3 flex size-9 items-center justify-center rounded-lg text-ink-500 hover:bg-zinc-100"
              aria-label="Close menu"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
            {sidebar(() => setOpen(false))}
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1 pt-14 lg:pt-0">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 lg:py-10">{children}</div>
      </main>
    </div>
  );
}
