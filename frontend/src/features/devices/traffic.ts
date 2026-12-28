import { useQuery } from "@tanstack/react-query";

import { api, type Device, type SeriesMeta } from "@/lib/api";
import type { ChartPoint } from "@/hooks/useHistory";
import type { LivePoint } from "@/lib/liveStore";

export function useTrafficSources() {
  return useQuery({
    queryKey: ["series", "throughput"],
    queryFn: () => api.get<SeriesMeta[]>("/metrics/series"),
    refetchInterval: 60_000,
    staleTime: 15_000,
  });
}

export interface TrafficSource {
  sourceId: number;
  label: string;
  scope: "device" | "net" | "wan";
  interval: number;
}

// A gateway owns many clients' series. Only its MAC-labelled client counters
// describe the selected device. Host and WAN counters use the reporting asset.
export function trafficSource(device: Pick<Device, "id" | "primary_mac" | "merged_into_id">, series: SeriesMeta[]): TrafficSource | null {
  if (device.merged_into_id != null) return null;
  const client = series.find((s) =>
    s.observation_point === "gateway_per_device" && s.metric === "device.rx_bps" &&
    s.label.toLowerCase() === device.primary_mac?.toLowerCase()
  );
  const own = series.filter((s) => s.asset_id === device.id);
  const wan = own.find((s) => s.metric === "wan.rx_bps");
  const hosts = own.filter((s) => s.metric === "net.rx_bps" && !/^(lo$|docker|br-|veth|virbr)/.test(s.label));
  const source = client ?? wan ?? hosts[0];
  if (!source) return null;
  return {
    sourceId: source.source_id,
    label: source.label,
    scope: client ? "device" : wan ? "wan" : "net",
    interval: source.interval_s,
  };
}

export function sourceLabel(source: TrafficSource) {
  if (source.scope === "device") return "Gateway · client traffic";
  if (source.scope === "wan") return "Gateway · WAN total";
  return `Host · ${source.label}`;
}

// One-second history buckets can be empty between scheduled gateway reports.
// Break the line only when a report is missing, including on reconnect.
export function trafficPoints(points: ChartPoint[], interval: number): ChartPoint[] {
  const result: ChartPoint[] = [];
  for (const point of points) {
    if (point.v === null) continue;
    const previous = result.at(-1);
    if (previous && point.t - previous.t > interval * 1500) {
      result.push({ t: previous.t + interval * 1000, v: null });
    }
    result.push(point);
  }
  return result;
}

export function currentRate(point: LivePoint | undefined, interval: number, now: number) {
  if (!point || now - point.t > Math.max(10, interval * 3) * 1000) return null;
  return point.v;
}
