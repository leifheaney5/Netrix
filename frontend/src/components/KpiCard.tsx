import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { Skeleton } from "@/components/ui/primitives";
import { DemoTag, Provenance, StateBadge } from "@/components/ui/status";
import type { Kpi } from "@/lib/api";
import { cn } from "@/lib/cn";
import { scaleBps } from "@/lib/format";

function display(value: number | null | undefined, unit: string): { value: string; unit: string } {
  if (value === null || value === undefined) return { value: "—", unit: "" };
  switch (unit) {
    case "bit/s":
      return scaleBps(value);
    case "ms":
      return { value: value < 10 ? value.toFixed(2) : value < 100 ? value.toFixed(1) : value.toFixed(0), unit: "ms" };
    case "percent":
      return { value: value.toFixed(value > 0 && value < 10 ? 1 : 0), unit: "%" };
    default:
      return { value: String(Math.round(value)), unit: "" };
  }
}

interface Props {
  kpi: Kpi | undefined;
  icon: ReactNode;
  to: string;
  /** Fresher value from the live stream, if any (overrides the polled KPI value). */
  live?: { value: number; ts: string } | null;
  footer?: ReactNode;
  demo?: boolean;
}

/**
 * A KPI is only a number when it was measured. Otherwise the card shows the state
 * (Unknown / Unavailable / Unsupported) and the reason — never a zero or a guess.
 */
export function KpiCard({ kpi, icon, to, live, footer, demo }: Props) {
  if (!kpi) {
    return (
      <div className="min-h-[132px] bg-surface p-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-3 h-7 w-20" />
        <Skeleton className="mt-3 h-3 w-28" />
      </div>
    );
  }
  const measured = kpi.value !== null && kpi.value !== undefined;
  const value = live && measured ? live.value : kpi.value;
  const ts = live && measured ? live.ts : kpi.ts;
  const d = display(value, kpi.unit);
  return (
    <Link
      to={to}
      data-testid={`kpi-${kpi.key}`}
      data-state={kpi.state}
      className="group relative flex min-w-0 flex-col bg-surface px-3.5 py-3 transition-colors hover:bg-raised focus-visible:z-10"
      aria-label={`${kpi.label}: ${measured ? `${d.value} ${d.unit}` : kpi.state}. Open details.`}
    >
      <div className="flex items-start justify-between gap-1.5">
        <span className="flex min-w-0 items-center gap-1.5 text-[12px] font-medium leading-snug text-muted">
          <span className="hidden shrink-0 text-faint sm:inline">{icon}</span>
          {kpi.label}
        </span>
        {demo ? <DemoTag /> : <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-faint opacity-50 group-hover:text-accent group-hover:opacity-100" aria-hidden />}
      </div>
      <div className="mt-2.5 flex min-h-[33px] flex-wrap items-baseline gap-1.5">
        {measured ? (
          <>
            <span className={cn("num font-mono text-[29px] font-semibold leading-none tracking-tight", kpi.state === "stale" ? "text-muted" : "text-ink")}>{d.value}</span>
            <span className="font-mono text-[11px] text-muted">{d.unit}</span>
            {kpi.state === "stale" && <StateBadge state="stale" />}
          </>
        ) : (
          <StateBadge state={kpi.state} />
        )}
      </div>
      {footer && <div className="mt-1">{footer}</div>}
      <div className="mt-auto pt-2">
        {!measured && kpi.reason ? (
          <p title={kpi.reason} className="text-[11px] leading-snug text-faint">{kpi.reason}</p>
        ) : (
          <Provenance ts={ts} source={kpi.source} point={kpi.observation_point} />
        )}
      </div>
    </Link>
  );
}
