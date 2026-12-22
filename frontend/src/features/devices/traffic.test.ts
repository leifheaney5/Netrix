import { describe, expect, it } from "vitest";

import type { SeriesMeta } from "@/lib/api";

import { currentRate, trafficSource } from "./traffic";

const mac = "00:00:5e:00:53:aa";
const device = { id: 2, primary_mac: mac, merged_into_id: null };
const gateway = { id: 1, primary_mac: null, merged_into_id: null };
const client: SeriesMeta = {
  id: 10, asset_id: gateway.id, source_id: 8, label: mac, metric: "device.rx_bps",
  observation_point: "gateway_per_device", interval_s: 1, unit: "bit/s",
  coverage: null, first_ts: null, last_ts: null, quality: "synthetic",
};
const host = { ...client, source_id: 9, asset_id: device.id, metric: "net.rx_bps", observation_point: "host_nic", label: "eth0" };

describe("device traffic attribution", () => {
  it("matches client rates by MAC regardless of the gateway's asset ID", () => {
    const sources = [host, { ...client, label: "00:00:5e:00:53:01" }, client];
    expect(trafficSource({ ...device, primary_mac: mac.toUpperCase() }, sources)).toMatchObject({ sourceId: 8, scope: "device", label: mac });
    expect(trafficSource(gateway, sources)).toBeNull();
  });

  it("keeps host and WAN scopes distinct and excludes another device's interface", () => {
    const wan = { ...client, metric: "wan.rx_bps", label: "wan0", observation_point: "gateway" };
    expect(trafficSource(device, [wan, host])).toMatchObject({ scope: "net", label: "eth0" });
    expect(trafficSource(gateway, [wan, host])).toMatchObject({ scope: "wan", label: "wan0" });
    expect(trafficSource({ ...device, id: 3 }, [host, wan])).toBeNull();
    expect(trafficSource({ ...device, merged_into_id: 3 }, [client])).toBeNull();
  });

  it("distinguishes a measured zero from a stale or missing reading", () => {
    expect(currentRate({ t: 500, v: 0 }, 1, 1000)).toBe(0);
    expect(currentRate({ t: 500, v: 83 }, 1, 20_000)).toBeNull();
    expect(currentRate(undefined, 1, 1000)).toBeNull();
  });
});
