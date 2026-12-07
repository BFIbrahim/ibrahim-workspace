"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BriefcaseBusiness,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CircleUserRound,
  ClipboardList,
  Layers3,
  Menu,
  MessageSquareText,
  Settings,
  UsersRound,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { LogoutButton } from "@/components/logout-button";
import { ThemeToggle } from "@/components/theme-provider";

const navigation = [
  { label: "Dashboard", icon: BarChart3, href: "/dashboard" },
  { label: "Projects", icon: BriefcaseBusiness, href: "/dashboard/projects", managerOnly: true },
  { label: "Developers", icon: UsersRound, href: "/dashboard/developers", managerOnly: true },
  { label: "Daily Work", icon: CalendarDays, href: "/dashboard/daily-work" },
  { label: "Performance", icon: ChartNoAxesCombined, href: "/dashboard/performance", managerOnly: true },
  { label: "Reports", icon: ClipboardList, href: "/dashboard/reports" },
  { label: "Discord Updates", icon: MessageSquareText, href: "/dashboard/discord-updates" },
  { label: "Settings", icon: Settings, href: "/dashboard/settings" },
];

function NavigationLinks({ onNavigate, user }: { onNavigate?: () => void; user: SessionUser }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary navigation" className="space-y-1">
      {navigation.map(item => {
        if (item.managerOnly && user.role === "MEMBER") return null;
        const Icon = item.icon;
        const active = item.href === "/dashboard"
          ? pathname === item.href
          : Boolean(item.href && pathname.startsWith(item.href));
        const contents = (
          <>
            <Icon aria-hidden="true" className="size-[18px] shrink-0" />
            <span className="flex-1">{item.label}</span>
          </>
        );
        if (item.href) {
          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${active ? "bg-violet-400/10 font-semibold text-violet-200 ring-1 ring-inset ring-violet-200/10" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}
              href={item.href}
              key={item.label}
              onClick={onNavigate}
            >
              {contents}
            </Link>
          );
        }
        return <span aria-disabled="true" className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-500" key={item.label} title={`${item.label} will be added in a later stage.`}>{contents}</span>;
      })}
    </nav>
  );
}

function UserIdentity({ user, variant = "header" }: { user: SessionUser; variant?: "header" | "sidebar" }) {
  const isSidebar = variant === "sidebar";
  const initials = user.name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${isSidebar ? "bg-white/10 text-cyan-100" : "bg-primary/10 text-primary"}`}>{initials || <CircleUserRound aria-hidden="true" className="size-4" />}</span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-medium ${isSidebar ? "text-white" : "text-foreground"}`}>{user.name}</span>
        <span className={`block text-xs capitalize ${isSidebar ? "text-slate-400" : "text-muted-foreground"}`}>{user.role.toLowerCase()}</span>
      </span>
      <ChevronDown aria-hidden="true" className={`size-4 ${isSidebar ? "text-slate-400" : "text-muted-foreground"}`} />
    </div>
  );
}

export function DashboardShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const currentPage = navigation.find(item => item.href && (item.href === "/dashboard" ? pathname === item.href : pathname.startsWith(item.href)));
  const PageIcon = currentPage?.icon ?? Layers3;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="hidden border-r border-[#292845] bg-[#15152c] text-slate-100 lg:flex lg:min-h-screen lg:flex-col print:hidden">
        <Link className="flex items-center gap-3 px-6 py-6 font-semibold text-white" href="/dashboard">
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 to-fuchsia-500 text-white shadow-lg shadow-indigo-950/40"><Layers3 aria-hidden="true" className="size-[18px]" /></span>
          Ibrahim Workstation
        </Link>
        <p className="px-6 pb-3 pt-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Workspace</p>
        <div className="px-3"><NavigationLinks user={user} /></div>
        <div className="mt-auto border-t border-[#292845] p-4">
          <UserIdentity user={user} variant="sidebar" />
          <div className="mt-4"><LogoutButton /></div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-background/90 px-4 backdrop-blur-xl sm:px-7 lg:px-10 print:hidden">
          <div className="flex items-center gap-3">
            <button
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
              className="grid size-9 place-items-center rounded-lg border lg:hidden"
              onClick={() => setMobileOpen(!mobileOpen)}
              type="button"
            >
              {mobileOpen ? <X aria-hidden="true" className="size-4" /> : <Menu aria-hidden="true" className="size-4" />}
            </button>
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20 lg:hidden"><PageIcon aria-hidden="true" className="size-4" /></span>
            <span className="text-sm font-semibold lg:hidden">{currentPage?.label ?? "Workspace"}</span>
            <span className="hidden items-center gap-2.5 text-sm font-medium text-muted-foreground lg:inline-flex">
              <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20"><PageIcon aria-hidden="true" className="size-4" /></span>
              {currentPage?.label ?? "Workspace"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <div className="hidden sm:block"><UserIdentity user={user} /></div>
          </div>
        </header>

        {mobileOpen && (
          <div className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden print:hidden" onClick={() => setMobileOpen(false)}>
            <aside
              aria-label="Mobile navigation"
              className="flex h-full w-[min(84vw,300px)] flex-col border-r border-[#292845] bg-[#15152c] p-4 text-slate-100 shadow-xl"
              onClick={event => event.stopPropagation()}
            >
              <div className="mb-6 flex items-center gap-3 px-2 py-2 font-semibold text-white">
                <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 to-fuchsia-500 text-white"><Layers3 aria-hidden="true" className="size-[18px]" /></span>
                Ibrahim Workstation
              </div>
              <p className="px-3 pb-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Workspace</p>
              <NavigationLinks onNavigate={() => setMobileOpen(false)} user={user} />
              <div className="mt-auto border-t border-[#292845] pt-4">
                <UserIdentity user={user} variant="sidebar" />
                <div className="mt-4"><LogoutButton /></div>
              </div>
            </aside>
          </div>
        )}

        <main className="workspace-main mx-auto w-full max-w-[1500px] px-4 py-7 sm:px-7 sm:py-9 lg:px-10 print:max-w-none print:px-0 print:py-0">{children}</main>
      </div>
    </div>
  );
}
