"use strict";

const { randomUUID } = require("node:crypto");
const { isIPv4 } = require("node:net");

// Read only the visible Network Map table. Never inspect login fields, cookies,
// router requests or response bodies. Speed Limit is a different column.
function readTable(expectedOrigin) {
  if (location.origin !== expectedOrigin) return [];
  const table = Array.from(document.querySelectorAll("table.su-table__body"))
    .find(t => t.offsetWidth && t.tHead?.innerText.includes("Real-time Rate"));
  if (!table) return [];
  const headers = Array.from(table.tHead.rows[0].cells, cell => cell.innerText.trim());
  const info = headers.indexOf("Device Info");
  const rate = headers.indexOf("Real-time Rate");
  if (info < 0 || rate < 0) return [];
  return Array.from(table.tBodies[0].rows).filter(row => row.offsetWidth && row.cells[info]?.querySelector(".mac"))
    .map(row => {
      const entry = row.cells[info];
      const text = selector => entry.querySelector(selector)?.innerText.trim() || "";
      // The BE550 v2 displays upload above download. Verify the arrow stems
      // before trusting that order. An unfamiliar icon layout means no rates.
      const cell = row.cells[rate];
      const stems = Array.from(cell.querySelectorAll("svg"), icon =>
        icon.querySelector("path:last-child")?.getAttribute("d"));
      const rates = stems.length === 2 && stems[0] === "M13 7v14h-2V7z" && stems[1] === "M13 3v14h-2V3z"
        ? Array.from(cell.querySelectorAll("span.text"), el => el.innerText.trim()) : [];
      return { name: text(".name"), ip: text(".ip"), mac: text(".mac"), rates };
    });
}

function bitsPerSecond(text) {
  const m = /^(\d+(?:\.\d+)?)\s*([kKMG]?)b(?:ps|\/s)$/.exec(text);
  if (!m) return null;
  const value = Number(m[1]) * ({ "": 1, K: 1e3, M: 1e6, G: 1e9 })[m[2].toUpperCase()];
  return Number.isFinite(value) ? Math.round(value) : null;
}

function makeBatch(rows, router, ts) {
  const neighbors = [];
  const samples = [];
  const seen = new Set();
  for (const row of rows) {
    const mac = row.mac.toLowerCase().replaceAll("-", ":");
    if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(mac) || (parseInt(mac, 16) & 1) ||
        mac === "00:00:00:00:00:00" || mac === router.mac || !isIPv4(row.ip) || row.ip === "0.0.0.0") continue;
    if (seen.has(mac)) return null; // ambiguous row or a table being redrawn
    seen.add(mac);
    const hostname = row.name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 255);
    neighbors.push({ ip: row.ip, mac, hostname: hostname || null });
    if (row.rates.length !== 2) continue;
    const [up, down] = row.rates.map(bitsPerSecond);
    if (up === null || down === null) continue;
    for (const [metric, value] of [["device.tx_bps", up], ["device.rx_bps", down]]) {
      samples.push({ metric, label: mac, value, ts, unit: "bit/s", interval_s: 20, quality: "measured" });
    }
  }
  if (!neighbors.length) return null;
  return {
    schema_version: 1, batch_id: randomUUID(), sent_at: ts,
    agent: { agent_uid: router.uid, hostname: "TP-Link Archer BE550", platform: "router", agent_version: "1.0" },
    heartbeat: { ts, capabilities: [
      { name: "router_clients", status: "supported", detail: "Connected clients visible in the router’s Network Map." },
      { name: "per_device_traffic", status: samples.length ? "supported" : "unavailable",
        detail: "Upload and download rates reported by the router, rounded to its display precision." },
    ] },
    inventory: {
      collected_at: ts, neighbors_status: "ok", neighbors,
      interfaces: [{ name: "LAN", mac: router.mac, addresses: [{ family: "ipv4", address: router.gateway }] }],
    },
    samples,
  };
}

module.exports = { bitsPerSecond, makeBatch, readTable };
