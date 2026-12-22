import { useQuery } from "@tanstack/react-query";
import { Activity, Bell, FlaskConical, Gauge, LayoutDashboard, Lightbulb, LogOut, Menu, MonitorSmartphone, Settings, ShieldCheck, UserRound, Wifi, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";

import { LiveIndicator } from "@/components/LiveIndicator";
import { Logo } from "@/components/Logo";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/overlays";
import { useAuth } from "@/hooks/useAuth";
import { PERIODS, usePeriod } from "@/hooks/usePeriod";
import { api, type Alert } from "@/lib/api";
import { cn } from "@/lib/cn";
import { liveStore } from "@/lib/liveStore";
import { useQueryClient } from "@tanstack/react-query";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true, group: "Observe" },
  { to: "/devices", label: "Devices", icon: MonitorSmartphone, group: "Observe" },
  { to: "/traffic", label: "Traffic", icon: Activity, group: "Observe" },
  { to: "/connectivity", label: "Connectivity", icon: Wifi, group: "Observe" },
  { to: "/security", label: "Security", icon: ShieldCheck, group: "Investigate" },
  { to: "/alerts", label: "Alerts", icon: Bell, group: "Investigate" },
  { to: "/insights", label: "Insights", icon: Lightbulb, group: "Investigate" },
  { to: "/settings", label: "Settings", icon: Settings, group: "Manage" },
];
const NAV_GROUPS = ["Observe", "Investigate", "Manage"];

export function DemoBanner() {
  return (
    <div
      role="note"
      data-testid="demo-banner"
      className="flex items-center gap-3 border-b border-warn/30 bg-[#28251d] px-4 py-2 text-xs leading-snug text-muted sm:px-6"
    >
      <FlaskConical className="h-4 w-4 shrink-0 text-warn" aria-hidden />
      <span className="shrink-0 font-mono text-[11px] font-bold tracking-wide text-warn">DEMO MODE</span>
      <span className="border-l border-warn/30 pl-3">All devices, metrics, alerts and findings are synthetic.</span>
    </div>
  );
}

export function PeriodSelector() {
  const { period, setPeriod } = usePeriod();
  return (
    <div role="group" aria-label="Time period" className="flex divide-x divide-line rounded-[3px] border border-line bg-surface">
      {PERIODS.map((p) => (
        <button
          key={p.key}
          type="button"
          aria-pressed={period.key === p.key}
          onClick={() => setPeriod(p.key)}
          className={cn(
            "px-1.5 py-1.5 font-mono text-[11px] transition-colors sm:px-2.5",
            period.key === p.key ? "bg-accent/15 font-semibold text-accent" : "text-muted hover:text-ink",
          )}
        >
          {p.key}
        </button>
      ))}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { me, demoMode, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const alerts = useQuery({ queryKey: ["alerts", "active"], queryFn: () => api.get<Alert[]>("/alerts", { state: "active" }), refetchInterval: 30_000 });
  const firing = alerts.data?.filter((a) => a.state === "firing").length ?? 0;

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [open]);
  function closeNavigation() {
    setOpen(false);
    menuButton.current?.focus();
  }
  // Alert transitions pushed over the live stream refresh the alert-related queries immediately.
  useEffect(
    () =>
      liveStore.onEvent((e) => {
        if (e.type === "alert") {
          void qc.invalidateQueries({ queryKey: ["alerts"] });
          void qc.invalidateQueries({ queryKey: ["overview"] });
        }
      }),
    [qc],
  );

  return (
    <div className="flex min-h-full flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-1.5 focus:text-sm focus:text-slate-950">
        Skip to content
      </a>
      {demoMode && <DemoBanner />}
      <div className="flex min-h-0 flex-1">
        <aside
          id="main-navigation"
          className={cn(
            "fixed inset-y-0 left-0 z-30 flex w-[220px] shrink-0 flex-col overflow-y-auto border-r border-line bg-surface transition-transform lg:inset-y-auto lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
            open ? "visible translate-x-0" : "invisible -translate-x-full lg:visible",
          )}
        >
          <div className="flex min-h-[76px] items-center justify-between border-b border-line px-4">
            <Logo size={32} />
            <button type="button" ref={closeButton} className="rounded-md p-1 text-muted hover:bg-raised lg:hidden" onClick={closeNavigation} aria-label="Close navigation">
              <X className="h-4 w-4" />
            </button>
          </div>
          <nav aria-label="Main" className="space-y-6 py-5">
            {NAV_GROUPS.map((group) => (
              <div key={group}>
                <p className="mb-2 px-5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">{group}</p>
                <div className="space-y-0.5">
                  {NAV.filter((item) => item.group === group).map(({ to, label, icon: Icon, end }) => (
                      <NavLink
                        key={to}
                        to={to}
                        end={end}
                        onClick={() => {
                          if (open) {
                            setOpen(false);
                            main.current?.focus();
                          }
                        }}
                        className={({ isActive }) =>
                          cn(
                            "group flex min-h-10 items-center gap-3 border-l-2 px-4 py-2 text-sm transition-colors",
                            isActive ? "border-accent bg-accent/[0.09] font-semibold text-ink" : "border-transparent text-muted hover:bg-raised hover:text-ink",
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <Icon className={cn("h-4 w-4", isActive ? "text-accent" : "text-faint group-hover:text-muted")} aria-hidden />
                            <span className="flex-1">{label}</span>
                            {label === "Alerts" && firing > 0 && (
                              <span className="num rounded-[2px] border border-crit/35 px-1.5 font-mono text-[11px] font-medium text-crit" aria-label={`${firing} firing`}>
                                {firing}
                              </span>
                            )}
                          </>
                        )}
                      </NavLink>
                  ))}
                </div>
              </div>
            ))}
          </nav>
          <div className="mt-auto border-t border-line px-5 py-4 text-xs leading-relaxed text-faint">
            <span className="mb-1.5 flex items-center gap-2 font-medium text-ink">
              <Gauge className="h-4 w-4 text-accent" aria-hidden /> Read-only observation
            </span>
            No scanning, exploitation or remote control.
          </div>
        </aside>
        {open && <button type="button" aria-label="Close navigation" className="fixed inset-0 z-20 bg-black/50 lg:hidden" onClick={closeNavigation} />}

        <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
          <header className="sticky top-0 z-10 flex min-h-[56px] flex-wrap items-center gap-2 border-b border-line bg-bg px-3 py-2 sm:gap-3 sm:px-4 lg:px-7">
            <button ref={menuButton} type="button" className="rounded-md p-1.5 text-muted hover:bg-raised lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation" aria-controls="main-navigation" aria-expanded={open}>
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden min-[360px]:block lg:hidden">
              <Logo withText={false} size={24} />
            </div>
            <span className="hidden items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-muted lg:inline-flex">
              <UserRound className="h-3.5 w-3.5 text-faint" aria-hidden />
              {me?.user.role === "viewer" ? "Viewer session" : "Administrator session"}
            </span>
            <div className="flex-1" />
            <LiveIndicator />
            <PeriodSelector />
            <button type="button" className="hidden rounded-md p-1.5 text-muted hover:bg-raised hover:text-ink sm:block" onClick={() => navigate("/settings")} aria-label="Settings">
              <Settings className="h-4 w-4" />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 rounded-[3px] border border-line bg-surface py-1 pl-1 pr-2.5 text-xs text-ink hover:border-faint" aria-label="Account menu">
                <span className="flex h-6 w-6 items-center justify-center border-r border-line text-muted">
                  <UserRound className="h-3.5 w-3.5" aria-hidden />
                </span>
                <span className="hidden sm:inline">{me?.user.username}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>
                  Signed in as {me?.user.username} · {me?.user.role}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/settings/access")}>
                  <UserRound className="h-4 w-4" aria-hidden /> Account & access
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void logout()} danger>
                  <LogOut className="h-4 w-4" aria-hidden /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>
          <main ref={main} id="main" tabIndex={-1} className="mx-auto w-full max-w-[1580px] flex-1 px-4 py-5 lg:px-7 lg:py-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
