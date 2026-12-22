import {
  ArrowUpRight, Box, Cable, Cpu, Gamepad2, HardDrive, Laptop, Monitor, Network,
  Printer, Router, Server, ShieldAlert, Smartphone, Tablet, Tv, Wifi, type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";

import { Timestamp } from "@/components/ui/status";
import type { Device } from "@/lib/api";
import { cn } from "@/lib/cn";
import { deviceTypeLabel } from "./types";

import { DeviceTraffic } from "./DeviceTraffic";
import { ConfidenceBadge, DefinitionList, Mono, RandomizedMacBadge } from "./bits";
import type { TrafficSource } from "./traffic";

const icons: Record<string, LucideIcon> = {
  router: Router, switch: Network, access_point: Wifi, desktop: Monitor,
  laptop: Laptop, phone: Smartphone, tablet: Tablet, server: Server,
  printer: Printer, console: Gamepad2, tv: Tv, iot: Cpu, nas: HardDrive,
};

export function DeviceIcon({ type, large = false }: { type: string; large?: boolean }) {
  const Icon = icons[type] ?? Box;
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-[3px] border",
      large ? "h-14 w-14 border-accent/30 bg-accent/10 text-accent" : "h-9 w-9 border-line bg-bg/60 text-muted")}>
      <Icon className={large ? "h-8 w-8" : "h-[19px] w-[19px]"} strokeWidth={1.6} aria-hidden />
    </span>
  );
}

export function DevicePresence({ device }: { device: Device }) {
  const { state, label, basis } = device.presence;
  const active = state === "reporting" || state === "seen_recently";
  return (
    <span title={basis} className="inline-flex items-center gap-2 text-xs text-muted">
      <span className={cn("h-2 w-2 shrink-0 rounded-full border", active ? "border-good bg-good" :
        state === "reporting_stale" || state === "agent_silent" ? "border-warn bg-warn" : "border-faint")} aria-hidden />
      {label}
    </span>
  );
}

export function DevicePreview({ device, source, href, returnState }: { returnState: { explorer: string }; device: Device; source: TrafficSource | null; href: string }) {
  return (
    <aside aria-label="Selected device" className="min-w-0 self-start rounded-[3px] border border-line bg-surface">
      <div className="border-b border-line p-5">
        <div className="flex items-center gap-3">
          <DeviceIcon type={device.asset_type} large />
          <div className="min-w-0">
            <h2 className="break-words text-lg font-semibold tracking-tight">{device.name}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-muted">
              {deviceTypeLabel(device.asset_type)}
              <DevicePresence device={device} />
            </div>
          </div>
        </div>
        <Link state={returnState} to={href} className="mt-4 flex h-9 items-center justify-center gap-2 rounded-[3px] bg-accent text-sm font-semibold text-slate-950 hover:bg-accent/90">
          Open device profile <ArrowUpRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      <div className="border-b border-line p-5"><DeviceTraffic key={device.id} source={source} compact /></div>
      <div className="space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Cable className="h-4 w-4 text-faint" aria-hidden />Identification</h2>
        <DefinitionList items={[
          {term: "IP address", value: <Mono>{device.primary_ip ?? "Unknown"}</Mono>},
          {term: "MAC address", value: <Mono>{device.primary_mac ?? "Unknown"}</Mono>},
          {term: "Identity", value: <ConfidenceBadge confidence={device.confidence} reason={device.confidence_reason} />},
          {term: "Last seen", value: <Timestamp ts={device.last_seen} className="text-xs" />},
          {term: "Source", value: <span className="text-xs">{device.last_seen_source ?? "Unknown"}</span>},
        ]} />
        {device.mac_randomized && <RandomizedMacBadge />}
      </div>
      {device.open_findings > 0 && (
        <Link state={returnState} to={`${href}?tab=findings`} className="flex items-center gap-2 border-t border-line px-5 py-3 text-sm text-warn hover:underline">
          <ShieldAlert className="h-4 w-4" aria-hidden />{device.open_findings} open {device.open_findings === 1 ? "finding" : "findings"}
          <ArrowUpRight className="ml-auto h-4 w-4" aria-hidden />
        </Link>
      )}
    </aside>
  );
}
