# TP-Link Archer BE550 v2 client bridge

The bridge reads **Network Map → Clients** in the English router interface. It sends
client names, IPv4 addresses, MAC addresses and current upload and download rates
to a private Netrix instance. The router controls the refresh rate, typically
about 20 seconds. The displayed rates are rounded and cannot establish WAN totals.

## Setup

Use a trusted computer with Chrome, Node.js 22 and an existing self-hosted Netrix
installation. The bridge targets the loopback address on port `8484` with redirects
disabled. For a new installation, set `OBSERVENET_PORT=8484` before following the
[self-hosting guide](../../docs/DEPLOY_SELF_HOSTED.md). Keep the bind address on
loopback and demo mode off.

1. From the repository root, run `npm ci --prefix frontend` to install the locked
   browser dependencies if they are not already installed.
2. Create a private directory **outside the checkout** with access limited to your
   account. Save the following two files there as UTF-8 text without a BOM.
   - In **Settings → Agent tokens**, create a dedicated Netrix agent token.
     Save only its value in `router.token`. Each token binds to one agent.
   - Create `gateway.json` using the template below. Replace both placeholders.
     Use the router's private IPv4 address and its LAN MAC address. Keep the
     `uid` stable and unique to this gateway.

```json
{
  "gateway": "<router IPv4 address>",
  "mac": "<router LAN MAC address>",
  "uid": "archer-bridge-01"
}
```

3. From the repository root, start the bridge with the path to the private directory.

```sh
node agents/tplink/bridge.cjs "<private directory>"
```

4. Verify the address in the new Chrome window. Sign in directly on the router,
   open **Network Map → Clients**, and clear any filters. Leave this view open.
   The bridge does not need the router password in a file or environment variable.
   It does not change router settings.
5. Open [Device Explorer](http://localhost:8484/devices). Compare a client's
   upload and download readings with the router's **Real-time Rate** column.
   The terminal reports counts only. Close the Chrome window to stop collection.

## Reading the results

- The bridge reports clients visible in the table with a valid IPv4 address and
  unicast MAC. A private or rotating MAC can cause a device to appear under a new identity.
- A reported zero is a measurement. Missing or unrecognized rates stay unavailable.
  An interrupted session leaves a gap in the chart. Previously seen clients remain
  in inventory.
- If updates stop, check the signed-in session, table language and local service.
  If the firmware changes the rate icons or refresh behavior, verify compatibility
  before trusting the readings. Revoke the dedicated token when retiring the bridge.

Run `node --test agents/tplink/clients.test.cjs` to check parsing, attribution and
refresh behavior with synthetic data. Keep router pages, profiles, session data
and configuration files outside the repository.
