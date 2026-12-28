import { ArrowDown, ArrowUp, ChartNoAxesColumn, type LucideIcon } from "lucide-react";

import { SERIES_COLORS, TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import { Skeleton } from "@/components/ui/primitives";
import { useSeriesHistory } from "@/hooks/useHistory";
import { useLiveLatest, useLiveSeries, useLiveStatus } from "@/hooks/useLive";
import { usePeriod } from "@/hooks/usePeriod";
import { cn } from "@/lib/cn";
import { scaleBps } from "@/lib/format";
import { seriesKey, type LivePoint } from "@/lib/liveStore";

import { currentRate, sourceLabel, trafficPoints, type TrafficSource } from "./traffic";

function Rate({ icon: Icon, value, label, compact }: { icon: LucideIcon; value: number | null; label: string; compact: boolean }) {
  const rate = scaleBps(value);
  return (
    <div className="min-w-0">
      <span className={cn("flex items-center gap-1.5 text-xs text-muted", compact && "sr-only")}>{label}</span>
      <span className={cn("flex items-baseline gap-1 whitespace-nowrap font-mono", compact ? "text-xs" : "mt-1 text-xl font-medium")}>
        <Icon aria-hidden className={cn("self-center", compact ? "h-3 w-3" : "h-4 w-4", Icon === ArrowDown ? "text-accent" : "text-warn")} />
        {rate.value}
        <span className={cn("font-normal text-muted", compact ? "text-[10px]" : "text-xs")}>{rate.unit}</span>
      </span>
    </div>
  );
}

export function Rates({ source, compact = false }: { source: TrafficSource; compact?: boolean }) {
  const { status } = useLiveStatus();
  const rx = useLiveLatest(seriesKey(source.sourceId, `${source.scope}.rx_bps`, source.label));
  const tx = useLiveLatest(seriesKey(source.sourceId, `${source.scope}.tx_bps`, source.label));
  const now = Date.now();
  return (
    <div className={cn(compact ? "space-y-0.5" : "grid grid-cols-2 gap-2")} title={sourceLabel(source)}>
      <Rate icon={ArrowDown} label={source.scope === "device" ? "Download" : "Receive"} compact={compact} value={status === "live" ? currentRate(rx, source.interval, now) : null} />
      <Rate icon={ArrowUp} label={source.scope === "device" ? "Upload" : "Transmit"} compact={compact} value={status === "live" ? currentRate(tx, source.interval, now) : null} />
    </div>
  );
}

// Show only samples seen by this browser. Time gaps break the trace.
function trace(points: LivePoint[], now: number, peak: number, interval: number) {
  let previous: number | undefined;
  return points.map(({ t, v }) => {
    const command = previous === undefined || t - previous > interval * 1500 ? "M" : "L";
    previous = t;
    return `${command}${((t - now + 60_000) / 600).toFixed(1)} ${(30 - 28 * v / peak).toFixed(1)}`;
  }).join(" ");
}

export function TrafficTrace({ source }: { source: TrafficSource }) {
  const { status } = useLiveStatus();
  const incoming = useLiveSeries(seriesKey(source.sourceId, `${source.scope}.rx_bps`, source.label));
  const outgoing = useLiveSeries(seriesKey(source.sourceId, `${source.scope}.tx_bps`, source.label));
  const now = Date.now();
  const rx = incoming.slice(-61).filter(point => point.t >= now - 60_000);
  const tx = outgoing.slice(-61).filter(point => point.t >= now - 60_000);
  if (status !== "live" || Math.max(rx.length, tx.length) < 2) return null;
  const peak = Math.max(1, ...rx.map(p => p.v), ...tx.map(p => p.v));
  return (
    <svg aria-hidden viewBox="0 0 100 32" preserveAspectRatio="none" className="h-8 w-full" fill="none" strokeWidth="1.3">
      <path d={trace(rx, now, peak, source.interval)} stroke={SERIES_COLORS[0]} />
      <path d={trace(tx, now, peak, source.interval)} stroke={SERIES_COLORS[1]} />
    </svg>
  );
}

export function DeviceTraffic({ source, compact = false }: { source: TrafficSource | null; compact?: boolean }) {
  const { period } = usePeriod();
  const rx = useSeriesHistory(source && { ...source, metric: `${source.scope}.rx_bps` }, period);
  const tx = useSeriesHistory(source && { ...source, metric: `${source.scope}.tx_bps` }, period);
  if (!source) {
    return (
      <div className="flex items-start gap-3 py-3 text-sm">
        <ChartNoAxesColumn className="h-5 w-5 shrink-0 text-faint" aria-hidden />
        <div>
          <h3 className="font-medium">No traffic counters</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">This device needs a reporting interface or per-client counters from a gateway to show traffic.</p>
        </div>
      </div>
    );
  }
  const plot = (points: typeof rx.points) => period.bucket < source.interval || period.live ? trafficPoints(points, source.interval) : points;
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="text-sm font-semibold">Throughput</h2>
        <p className="text-xs text-muted">{sourceLabel(source)} · {period.label}</p>
      </div>
      <Rates source={source} />
      {rx.isError || tx.isError ? (
        <p role="alert" className="text-xs text-warn">Traffic history is currently unavailable.</p>
      ) : rx.isLoading || tx.isLoading ? (
        <Skeleton className="h-36 w-full" />
      ) : (
        <TimeSeriesChart
          unit="bit/s"
          height={compact ? 135 : 214}
          spanSeconds={period.seconds}
          ariaLabel={`${sourceLabel(source)} over the last ${period.label}.`}
          series={[
            { key: "rx", name: source.scope === "device" ? "Download" : "Receive", color: SERIES_COLORS[0], points: plot(rx.points), fill: true },
            { key: "tx", name: source.scope === "device" ? "Upload" : "Transmit", color: SERIES_COLORS[1], points: plot(tx.points) },
          ]}
          emptyHint="No samples recorded in this period."
        />
      )}
    </div>
  );
}
