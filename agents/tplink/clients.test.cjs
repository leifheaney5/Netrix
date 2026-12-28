"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { bitsPerSecond, makeBatch, readTable } = require("./clients.cjs");
const { connect } = require("./bridge.cjs");

// RFC 5737 TEST-NET-1 and RFC 7042 documentation addresses only.
const router = { gateway: "192.0.2.1", mac: "00:00:5e:00:53:01", uid: "example-router" };
const row = { mac: "00-00-5E-00-53-02", name: "Example", ip: "192.0.2.2", rates: ["0 Kbps", "1.25 Mbps"] };
const origin = "https://" + router.gateway;

test("rate units distinguish bits from bytes and unavailable values", () => {
  assert.equal(bitsPerSecond("0 Kbps"), 0);
  assert.equal(bitsPerSecond("1.2 Gbps"), 1_200_000_000);
  assert.equal(bitsPerSecond("0.52 Kbps"), 520);
  for (const invalid of ["", "-", "1 MB/s", "-5 Kbps", "8", "Unlimited"]) {
    assert.equal(bitsPerSecond(invalid), null);
  }
});

test("matches all clients by MAC in both directions, including idle devices beyond the first 25", () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    ...row, ip: "192.0.2." + (i + 2),
    mac: "00:00:5e:00:53:" + (i + 2).toString(16).padStart(2, "0"),
    rates: [i + " Kbps", i * 2 + " Mbps"],
  }));
  const batch = makeBatch(rows, router, new Date().toISOString());
  assert.equal(batch.inventory.neighbors.length, rows.length);
  assert.equal(batch.samples.length, rows.length * 2);
  rows.forEach(({ mac }, i) => {
    const rates = Object.fromEntries(batch.samples.filter(s => s.label === mac).map(s => [s.metric, s.value]));
    assert.deepEqual(rates, { "device.tx_bps": i * 1000, "device.rx_bps": i * 2_000_000 });
  });
});

test("ambiguous identities and unavailable rates never become invented zeroes", () => {
  assert.equal(makeBatch([row, row], router, "t"), null);
  assert.equal(makeBatch([{ ...row, mac: "unknown" }], router, "t"), null);
  const batch = makeBatch([{ ...row, rates: ["0 Kbps", "—"] }], router, "t");
  assert.equal(batch.inventory.neighbors[0].mac, "00:00:5e:00:53:02");
  assert.equal(batch.samples.length, 0);
});

test("only a completed client refresh can report a reading, including identical zeroes", async () => {
  let now = 0;
  const page = new EventEmitter();
  page.mainFrame = () => page;
  page.url = () => origin;
  page.evaluate = async (reader, expected) => {
    assert.equal(reader, readTable);
    assert.equal(expected, origin);
    return [{ ...row, rates: ["0 Kbps", "0 Kbps"] }];
  };
  const request = (form = "client_options", ok = true) => page.emit("requestfinished", {
    resourceType: () => "xhr", url: () => origin + "/?form=" + form,
    frame: page.mainFrame, existingResponse: () => ({ ok: () => ok }),
  });
  const batches = [];
  const poll = connect(page, { router }, async (url, options) => {
    assert.equal(new URL(url).hostname, "127.0.0.1");
    assert.equal(options.redirect, "error");
    batches.push(JSON.parse(options.body));
    return { status: 202, json: async () => ({ samples: 2 }) };
  }, () => now);
  request("internet");
  now += 1500;
  assert.equal(await poll(), undefined);
  for (let i = 0; i < 4; ++i) {
    request();
    now += 1500;
    assert.deepEqual(await poll(), { clients: 1, measured: 1 });
    now += 18500;
    assert.equal(await poll(), undefined);
  }
  request("client_options", false);
  now += 2000;
  await poll();
  request();
  now += 6000;
  await poll();
  request();
  page.emit("framenavigated", page);
  now += 2000;
  await poll();
  assert.equal(batches.length, 4);
  assert.ok(batches.every(batch => batch.samples.every(s => s.value === 0)));
});
