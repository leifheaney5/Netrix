"use strict";

const { readFileSync } = require("node:fs");
const { isIPv4 } = require("node:net");
const { join } = require("node:path");
const { setTimeout: sleep } = require("node:timers/promises");
const { makeBatch, readTable } = require("./clients.cjs");

function loadConfig(directory) {
  const router = JSON.parse(readFileSync(join(directory, "gateway.json"), "utf8"));
  const token = readFileSync(join(directory, "router.token"), "utf8").trim();
  if (!isIPv4(router.gateway) || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(router.gateway) ||
      !/^[a-z0-9_.:-]{8,64}$/i.test(router.uid ?? "") || !token) throw Error("Invalid configuration");
  router.mac = String(router.mac).toLowerCase().replaceAll("-", ":");
  if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(router.mac) || (parseInt(router.mac, 16) & 1) ||
      router.mac === "00:00:00:00:00:00") throw Error("Invalid gateway MAC");
  return { router, token };
}

// Use the router UI's own refresh cycle. A successful refresh can legitimately
// contain exactly the same rates as the preceding one. Unrelated requests and
// an old table left on screen cannot renew the last measurement.
function connect(page, { router, token }, send = fetch, clock = Date.now) {
  const origin = "https://" + router.gateway;
  let refreshed = null;
  page.on("framenavigated", frame => {
    if (frame === page.mainFrame()) refreshed = null;
  });
  page.on("requestfinished", request => {
    if (!["fetch", "xhr"].includes(request.resourceType())) return;
    const url = new URL(request.url());
    if (url.origin !== origin || url.searchParams.get("form") !== "client_options") return;
    const frame = request.frame();
    if (frame !== page.mainFrame()) return;
    const response = request.existingResponse();
    refreshed = response?.ok() ? clock() : null;
  });

  return async function poll() {
    if (new URL(page.url()).origin !== origin || refreshed === null) return;
    const age = clock() - refreshed;
    if (age < 1000) return; // allow the view to render the completed request
    const timestamp = refreshed;
    refreshed = null;
    if (age > 5000) return;
    const rows = await page.evaluate(readTable, origin);
    const batch = makeBatch(rows, router, new Date(timestamp).toISOString());
    if (!batch) return;
    const result = await send("http://127.0.0.1:8484/api/v1/ingest/agent", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(4000),
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(batch),
    });
    if (result.status !== 202) throw Error("Netrix rejected batch");
    const { samples } = await result.json();
    return { clients: batch.inventory.neighbors.length, measured: samples / 2 };
  };
}

async function main(directory) {
  const config = loadConfig(directory);
  const { chromium } = require("../../frontend/node_modules/playwright");
  const browser = await chromium.launch({ channel: "chrome", headless: false });
  try {
    const page = await browser.newPage({ acceptDownloads: false });
    const poll = connect(page, config);
    console.log("Sign in directly in Chrome and keep Network Map > Clients open.");
    // A local certificate warning must be reviewed by the operator in Chrome.
    await page.goto("https://" + config.router.gateway).catch(() => {
      console.warn("Check the router address and connection in Chrome.");
    });
    let last = Date.now();
    let waiting = false;
    while (!page.isClosed()) {
      try {
        const result = await poll();
        if (result) {
          last = Date.now();
          waiting = false;
          console.log("Connected clients: %d. Rate pairs: %d.", result.clients, result.measured);
        } else if (!waiting && Date.now() - last > 45000) {
          waiting = true;
          console.warn("Waiting for a fresh Clients table. Check the router session.");
        }
      } catch {
        console.warn("Reading skipped. Check the client list and the local Netrix service.");
      }
      await sleep(1000);
    }
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main(process.argv[2]).catch(() => {
    console.error("Could not start the bridge. Check the private configuration and Chrome installation.");
    process.exitCode = 1;
  });
}
module.exports = { connect, loadConfig };
