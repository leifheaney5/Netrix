import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronLeft, ChevronRight, Download, MonitorSmartphone, Search, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { Switch } from "@/components/ui/overlays";
import { Button, Card, EmptyState, ErrorState, Input, NativeSelect, PageHeader, Skeleton } from "@/components/ui/primitives";
import { Timestamp } from "@/components/ui/status";
import { FavoriteButton } from "@/features/devices/bits";
import { DeviceIcon, DevicePresence, DevicePreview } from "@/features/devices/DevicePreview";
import { Rates, TrafficTrace } from "@/features/devices/DeviceTraffic";
import { sourceLabel, trafficSource, useTrafficSources } from "@/features/devices/traffic";
import { ImportDialog } from "@/features/devices/ImportDialog";
import { RelationshipsPanel } from "@/features/devices/RelationshipsPanel";
import { ASSET_TYPES, deviceTypeLabel } from "@/features/devices/types";
import { useAuth } from "@/hooks/useAuth";
import { api, type Device, type DevicePage } from "@/lib/api";
import { cn } from "@/lib/cn";

const PAGE_SIZE = 25;
const EXPORT_LINK =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-[3px] border border-line bg-raised px-3.5 text-sm text-ink transition-colors hover:border-faint hover:bg-raised/70";

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

export function DevicesPage() {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const [filters, setFilters] = useSearchParams();
  const search = filters.get("q") ?? "";
  const assetType = filters.get("type") ?? "";
  const managed = filters.get("agent") ?? "";
  const favoritesOnly = filters.get("favorites") === "yes";
  const offset = Math.max(0, Number.parseInt(filters.get("offset") ?? "0", 10) || 0);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const q = useDebounced(search.trim(), 300);
  const sources = useTrafficSources();
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1280px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1280px)");
    const resize = () => setWide(media.matches);
    media.addEventListener("change", resize);
    resize();
    return () => media.removeEventListener("change", resize);
  }, []);

  function updateFilter(key: string, value: string) {
    const next = new URLSearchParams(filters);
    if (key !== "selected") {
      next.delete("selected");
      next.delete("offset");
    }
    if (value) next.set(key, value);
    else next.delete(key);
    setFilters(next, { replace: true });
  }

  const params = {
    q: q || undefined,
    asset_type: assetType || undefined,
    managed: managed === "" ? undefined : managed === "yes",
    favorite: favoritesOnly ? true : undefined,
    limit: PAGE_SIZE,
    offset,
  };
  const devices = useQuery({
    queryKey: ["devices", "list", params],
    queryFn: () => api.get<DevicePage>("/devices", params),
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
  });
  const favorite = useMutation({
    mutationFn: (d: Device) => api.patch<Device>(`/devices/${d.id}`, { favorite: !d.favorite }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["devices"] }),
  });

  const page = devices.data;
  const rows = (page?.items ?? []).map(device => ({ device, source: trafficSource(device, sources.data ?? []) }));
  const selected = rows.find(({ device }) => device.id === Number(filters.get("selected")))
    ?? rows.find(({ device, source }) => device.open_findings && source?.scope === "device")
    ?? rows.find(({ device }) => device.open_findings && device.primary_mac)
    ?? rows[0];
  const returnState = { explorer: filters.toString() };
  const filtered = !!(q || assetType || managed || favoritesOnly);
  const from = page && page.total ? page.offset + 1 : 0;
  const to = page ? Math.min(page.offset + page.items.length, page.total) : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Device Explorer"
        description={page && <span aria-live="polite">{page.total} {filtered ? "matching" : "known"} {page.total === 1 ? "device" : "devices"}{sources.data && ` · ${rows.filter(row => row.source).length} with traffic counters${page.total > PAGE_SIZE ? " on this page" : ""}`}</span>}
        actions={
          isAdmin && (
            <>
              <Button onClick={() => setImportOpen(true)}>
                <Upload className="h-3.5 w-3.5" aria-hidden /> Import client list
              </Button>
              <a className={EXPORT_LINK} href="/api/v1/export/devices?format=csv" download>
                <Download className="h-3.5 w-3.5" aria-hidden /> CSV
              </a>
              <a className={EXPORT_LINK} href="/api/v1/export/devices?format=json" download>
                <Download className="h-3.5 w-3.5" aria-hidden /> JSON
              </a>
            </>
          )
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px] min-[1560px]:grid-cols-[minmax(0,1fr)_375px]">
        <Card>
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 sm:gap-3">
            <div className="relative min-w-[155px] basis-full sm:flex-1">
              <label htmlFor="device-search" className="sr-only">
                Search devices
              </label>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
              <Input id="device-search" type="search" value={search} onChange={(e) => updateFilter("q", e.target.value)} maxLength={100} placeholder="Search name, IP, MAC or vendor" className="pl-9" />
            </div>
            <div className="min-w-[105px] flex-1 sm:flex-none">
              <label htmlFor="device-type" className="sr-only">
                Filter by type
              </label>
              <NativeSelect id="device-type" value={assetType} onChange={(e) => updateFilter("type", e.target.value)} className="px-2 text-xs sm:w-32 sm:text-sm">
                <option value="">All types</option>
                {ASSET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {deviceTypeLabel(t)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="min-w-[105px] flex-1 sm:flex-none">
              <label htmlFor="device-managed" className="sr-only">
                Filter by agent
              </label>
              <NativeSelect id="device-managed" value={managed} onChange={(e) => updateFilter("agent", e.target.value)} className="px-2 text-xs sm:w-36 sm:text-sm">
                <option value="">All sources</option>
                <option value="yes">Has an agent</option>
                <option value="no">Passive</option>
              </NativeSelect>
            </div>
            <div className="flex h-7 items-center gap-2 text-xs text-muted sm:h-9">
              <Switch id="fav-only" checked={favoritesOnly} onCheckedChange={(value) => updateFilter("favorites", value ? "yes" : "")} label="Favorites only" />
              <label htmlFor="fav-only">Favorites</label>
            </div>
          </div>

          {devices.isLoading ? (
            <div className="space-y-2 p-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : devices.isError ? (
            <ErrorState error={devices.error} retry={() => void devices.refetch()} />
          ) : page && page.items.length ? (
            <div className={cn(devices.isPlaceholderData && "opacity-60")}>
              <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_130px_122px_106px_72px] min-[1450px]:grid-cols-[minmax(0,1fr)_140px_130px_105px_100px_72px] items-center gap-3 border-b border-line bg-raised/50 px-4 py-2.5 font-mono text-[10px] uppercase tracking-wider text-muted md:grid">
                <span>Device</span><span>Network address</span><span>Presence</span><span className="hidden min-[1450px]:block">Last 60 s</span><span>Live traffic</span><span />
              </div>
              <ul aria-label="Known devices" className="divide-y divide-line/70">
                {rows.map(({ device: d, source }) => {
                  const current = d.id === selected?.device.id;
                  const open = expanded === d.id;
                  const href = `/devices/${d.id}`;
                  const title = (
                    <span className="flex min-w-0 items-center gap-3">
                      <DeviceIcon type={d.asset_type} />
                      <span className="min-w-0">
                        <span className="block break-words text-sm font-semibold" title={d.name}>{d.name}</span>
                        <span className="mt-0.5 block truncate text-xs text-muted">
                          {[deviceTypeLabel(d.asset_type), d.vendor, d.group_name].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </span>
                  );
                  return (
                    <li key={d.id}>
                      <div className={cn("relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 hover:bg-raised/50 md:grid-cols-[minmax(0,1fr)_130px_122px_106px_72px] min-[1450px]:grid-cols-[minmax(0,1fr)_140px_130px_105px_100px_72px]",
                        current && "xl:bg-accent/[0.065] xl:shadow-[inset_3px_0_rgb(var(--accent))]")}>
                        <div className="min-w-0">
                          <button type="button" className="hidden w-full min-w-0 text-left after:absolute after:inset-0 xl:block"
                            aria-pressed={current} aria-label={`Preview ${d.name}`} onClick={() => updateFilter("selected", String(d.id))}>
                            {title}
                          </button>
                          <Link to={href} state={returnState} className="block min-w-0 after:absolute after:inset-0 xl:hidden">{title}</Link>
                        </div>
                        <div className="col-start-1 row-start-2 min-w-0 font-mono text-xs md:col-auto md:row-auto">
                          <div className="truncate" title={d.primary_ip ?? undefined}>{d.primary_ip ?? "No IP reported"}</div>
                          <div className="mt-1 truncate text-[11px] text-faint">{d.primary_mac ?? "No MAC reported"}</div>
                        </div>
                        <div className="col-span-2 col-start-1 row-start-3 flex min-w-0 items-center gap-3 md:col-auto md:row-auto md:block">
                          <DevicePresence device={d} />
                          <div className="mt-0.5 text-[11px] text-faint">
                            <Timestamp ts={d.last_seen} />
                            {d.open_findings > 0 && <Link className="relative ml-2 text-warn hover:underline" to={`${href}?tab=findings`} state={returnState}>{d.open_findings} open</Link>}
                          </div>
                        </div>
                        <div className="hidden min-[1450px]:block">
                          {source && <TrafficTrace source={source} />}
                        </div>
                        <div className="col-start-2 row-start-2 md:col-auto md:row-auto">
                          {source ? <>
                            <Rates source={source} compact />
                            {source.scope !== "device" && <span className="block truncate text-[10px] text-muted" title={sourceLabel(source)}>{sourceLabel(source)}</span>}
                          </> : <span className="text-xs text-faint">{sources.isError ? "Unavailable" : sources.isLoading ? "Loading…" : "No counters"}</span>}
                        </div>
                        <div className="relative col-start-2 row-start-1 flex items-center justify-end md:col-auto md:row-auto">
                          {(isAdmin || d.favorite) && <FavoriteButton name={d.name} favorite={d.favorite} onToggle={isAdmin ? () => favorite.mutate(d) : undefined} disabled={favorite.isPending} />}
                          <button type="button" onClick={() => setExpanded(open ? null : d.id)} aria-expanded={open}
                            aria-controls={open ? `rel-${d.id}` : undefined} aria-label={`${open ? "Hide" : "Show"} relationships for ${d.name}`}
                            className="rounded p-1 text-faint hover:bg-raised hover:text-ink">
                            <ChevronDown className={cn("h-4 w-4", open && "rotate-180")} aria-hidden />
                          </button>
                          <Link to={href} state={returnState} aria-label={`Open ${d.name} profile`} className="p-1 text-muted hover:text-accent">
                            <ChevronRight className="h-4 w-4" aria-hidden />
                          </Link>
                        </div>
                      </div>
                      {open && <div id={`rel-${d.id}`} className="border-t border-line bg-bg/50 p-4"><RelationshipsPanel deviceId={d.id} /></div>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : filtered ? (
            <EmptyState icon={<Search className="h-5 w-5" />} title="No device matches these filters">
              Clear the search or filters to see everything that has been observed.
            </EmptyState>
          ) : (
            <EmptyState
              icon={<MonitorSmartphone className="h-5 w-5" />}
              title="No devices observed yet"
              action={
                isAdmin ? (
                  <Button size="sm" onClick={() => setImportOpen(true)}>
                    Import client list
                  </Button>
                ) : undefined
              }
            >
              This list is empty because nothing has been observed — Netrix does not invent devices. Entries appear when an agent reports its
              neighbour cache, when an agent registers itself, or when you import your router's client list. See{" "}
              <Link to="/settings/sources" className="text-accent hover:underline">
                Settings → Data sources
              </Link>
              .
            </EmptyState>
          )}

          {page && (page.total > PAGE_SIZE || offset > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-muted">
              <p className="num" aria-live="polite">
                {from}–{to} of {page.total} device(s)
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" disabled={offset === 0} onClick={() => updateFilter("offset", String(Math.max(0, offset - PAGE_SIZE)))}>
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden /> Previous
                </Button>
                <Button size="sm" disabled={to >= page.total} onClick={() => updateFilter("offset", String(offset + PAGE_SIZE))}>
                  Next <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </div>
            </div>
          )}
        </Card>

        {wide && selected && (
          <div className="sticky top-[72px] min-w-0">
            {sources.isError ? <ErrorState error={sources.error} retry={() => void sources.refetch()} /> :
              sources.isLoading ? <Skeleton className="h-64 w-full" /> :
                <DevicePreview device={selected.device} source={selected.source} returnState={returnState} href={`/devices/${selected.device.id}`} />}
          </div>
        )}
      </div>
      {page?.coverage_note && <p className="text-xs leading-relaxed text-faint">{page.coverage_note}</p>}
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
