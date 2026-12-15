"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Files,
  KeyRound,
  LayoutDashboard,
  LogOut,
  ScanText,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ShellUser {
  name: string;
  email: string;
  role: string;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function navItems(role: string) {
  const items = [
    { href: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/app/documents", label: "Documents", icon: Files },
    { href: "/app/search", label: "Search", icon: Search },
  ];
  if (role === "admin") {
    items.push({ href: "/app/team", label: "Team & access", icon: Users });
  }
  items.push({ href: "/app/account", label: "Account", icon: KeyRound });
  return items;
}

function isActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({ user }: { user: ShellUser }) {
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
      <div className="flex items-center gap-2.5 px-5 pb-5 pt-6">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm">
          <ScanText size={17} strokeWidth={2.2} />
        </span>
        <div>
          <p className="text-[15px] font-semibold leading-tight tracking-tight text-ink-900">
            DocIntel
          </p>
          <p className="text-[10.5px] text-ink-400">Document intelligence</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 pt-1">
        {navItems(user.role).map((item) => {
          const active = isActive(pathname, item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] transition-colors",
                active
                  ? "bg-brand-50 font-medium text-brand-700"
                  : "text-ink-600 hover:bg-slate-50 hover:text-ink-900"
              )}
            >
              <item.icon size={16} strokeWidth={active ? 2.2 : 1.9} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="px-3 pb-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-400">
            <ShieldCheck size={12} />{" "}
            {user.role === "admin"
              ? "Admin workspace"
              : user.role === "demo"
                ? "Read-only demo"
                : "Member access"}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-500">
            {user.role === "admin"
              ? "You can see every document and manage roles."
              : user.role === "demo"
                ? "Explore seeded documents. Uploads and edits are disabled."
                : "You can access documents you upload."}
          </p>
        </div>
      </div>

      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-semibold text-brand-700">
            {initials(user.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-ink-900">{user.name}</p>
            <p className="truncate text-[11px] text-ink-400">{user.email}</p>
          </div>
          <form action="/api/auth/logout" method="post">
            <button
              type="submit"
              title="Sign out"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-slate-100 hover:text-ink-700"
            >
              <LogOut size={15} />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}

export function MobileHeader({ user }: { user: ShellUser }) {
  const pathname = usePathname();
  const items = navItems(user.role);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur md:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <Link href="/app" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-600 text-white">
            <ScanText size={15} strokeWidth={2.2} />
          </span>
          <span className="text-[14px] font-semibold tracking-tight">DocIntel</span>
        </Link>
        <form action="/api/auth/logout" method="post">
          <button
            type="submit"
            title="Sign out"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-400 hover:bg-slate-100 hover:text-ink-700"
          >
            <LogOut size={16} />
          </button>
        </form>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-2">
        {items.map((item) => {
          const active = isActive(pathname, item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[12.5px]",
                active ? "bg-brand-50 font-medium text-brand-700" : "text-ink-500 hover:bg-slate-50"
              )}
            >
              <item.icon size={14} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
