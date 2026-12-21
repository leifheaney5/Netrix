# Remote access configuration

> The `observe.example.net` hostname and `observe-host` machine name are placeholders.
> Replace them with values for your own installation. The Cloudflare procedure is an
> example and has not been deployed or verified. The application includes trusted hosts,
> `Secure` cookies, CSRF protection and an optional Compose profile for `cloudflared`.

## Design

```
browser ──HTTPS──> Cloudflare edge ──(Access policy: who may reach the hostname)──>
        Cloudflare Tunnel <──outbound-only connection── cloudflared (Compose profile "tunnel")
                                                             │ http://web:8080 (internal Docker network)
                                                             ▼
                                              nginx ──> Netrix API (its own login, CSRF, roles)
```

- **No inbound port.** `cloudflared` dials out; the router needs no port forward and
  the stack keeps publishing only `127.0.0.1:8080`.
- **Defense in depth.** Layer 1: Cloudflare Access decides who may reach the hostname
  at all. Layer 2: Netrix's own login (Argon2id, server-side sessions, CSRF, roles).
  Either layer failing alone does not expose the inventory.
- **HTTPS** terminates at Cloudflare with a certificate for the hostname. The hop from
  `cloudflared` to `web` is plain HTTP inside the Docker network on the same host.
- **WebSocket** (`/api/v1/stream`) is proxied by Cloudflare and by nginx on the same
  origin, authenticated by the same session cookie.

Trade-off to accept knowingly: Cloudflare terminates TLS and can technically read the
traffic. See "Alternatives" if that is not acceptable.

## Prerequisite: the DNS zone

Cloudflare Tunnel public hostnames only work for zones that are **active in the same
Cloudflare account**. Check where `example.net` is hosted:

```bash
dig +short NS example.net
```

- Nameservers ending in `.ns.cloudflare.com` → continue below.
- Anything else → the zone is not on Cloudflare. A plain CNAME at another DNS host
  pointing to `<tunnel-id>.cfargotunnel.com` does **not** work (the edge only routes
  hostnames of zones in the tunnel's account; partial/CNAME setup is a paid-plan
  feature). Choose one of the alternatives at the end, or move the zone to Cloudflare
  first (add the site in the Cloudflare dashboard, import records, change nameservers
  at the registrar, wait for "Active").

You must control both the registrar and the Cloudflare account. Protect both with MFA.

## Steps (Cloudflare Tunnel + Access)

Order matters: create the Access application **before** the tunnel's public hostname so
the hostname is never reachable without the edge policy.

### 1. Zero Trust organisation

Cloudflare dashboard → Zero Trust. Pick a team name (it becomes
`<team>.cloudflareaccess.com`). Under Settings → Authentication, keep "One-time PIN" or
add an identity provider (Google, GitHub, …).

### 2. Access application (the edge policy)

Zero Trust → Access → Applications → Add an application → **Self-hosted**.

| Field | Value |
|---|---|
| Application name | Netrix |
| Application domain | `observe.example.net` |
| Session duration | 24 hours (or shorter) |
| Policy name | Owner only |
| Action | Allow |
| Include | Emails → your own address(es) |

Leave "Accept all available identity providers" as you prefer; require MFA at the
identity provider if it supports it.

Only if a remote agent (the Windows PC) must post through the hostname: add a second
self-hosted application limited to the two agent paths —
`observe.example.net/api/v1/ingest/agent` and
`observe.example.net/api/v1/agent/config` — with a policy of action
**Service Auth** including a service token (Access → Service Auth → Create service
token). Give the token's client id/secret to the agent (`-AccessHeadersFile`). Those
endpoints still require the Netrix collector token. If no remote agent is used,
skip this.

### 3. Tunnel

Zero Trust → Networks → Tunnels → Create a tunnel → **Cloudflared** → name it
`observe-host`. Copy the tunnel **token** shown in the install command (the long string
after `--token`). Do not run the suggested install command; the Compose profile runs
`cloudflared` for you.

In the tunnel's **Public Hostname** tab add:

| Field | Value |
|---|---|
| Subdomain | `observenet` |
| Domain | `example.net` |
| Type | HTTP |
| URL | `web:8080` |

Cloudflare creates the proxied CNAME record for `observe.example.net`
automatically.

### 4. Configure the stack on `observe-host`

Edit `.env`:

```
OBSERVENET_PUBLIC_URL=https://observe.example.net
OBSERVENET_ALLOWED_HOSTS=observe.example.net,localhost,127.0.0.1
CLOUDFLARE_TUNNEL_TOKEN=<token from step 3>
COMPOSE_PROFILES=collector,tunnel
```

```bash
docker compose up -d
```

```bash
docker compose logs --tail 20 cloudflared
```

Expect lines reporting registered tunnel connections.

Effects of the `https://` public URL: session cookies get the `Secure` flag and HSTS is
sent. From then on use the HTTPS hostname in the browser; plain
`http://127.0.0.1:8080` may no longer keep a session in browsers that refuse `Secure`
cookies over HTTP. The bundled collector is unaffected (it uses its bearer token on
loopback).

### 5. Zone settings

In the `example.net` zone: SSL/TLS → Edge Certificates → **Always Use HTTPS: On**,
minimum TLS 1.2. Network → **WebSockets: On** (default).

## Verification

Run these from a machine **outside** the home network unless stated.

DNS resolves to Cloudflare:

```bash
dig +short observe.example.net
```

TLS certificate and protocol:

```bash
openssl s_client -connect observe.example.net:443 -servername observe.example.net </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates
```

HTTP is redirected to HTTPS:

```bash
curl -sI http://observe.example.net/ | head -n 3
```

Expected: `301` with `Location: https://observe.example.net/`.

The edge policy is in front (no app content without Access):

```bash
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://observe.example.net/
```

Expected: `302` to `https://<team>.cloudflareaccess.com/cdn-cgi/access/login/…`.

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://observe.example.net/api/v1/devices
```

Expected: `302` (Access), never `200`.

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://observe.example.net/graphql
```

Expected: `302` (Access).

The application layer still requires its own login (run on `observe-host`, bypassing the
edge):

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/api/v1/devices
```

Expected: `401`.

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'content-type: application/json' -d '{"query":"{ networkSummary { deviceCount } }"}' http://127.0.0.1:8080/graphql
```

Expected: `401`.

The local port is not exposed to the LAN (run on `observe-host`):

```bash
ss -ltn | grep ':8080'
```

Expected: `127.0.0.1:8080` only.

In a browser: open `https://observe.example.net`, pass the Access login, then the
Netrix login. The header indicator should read **Live** (WebSocket through the
tunnel). In DevTools → Network → WS, `/api/v1/stream` should show status 101 and one
frame per second.

Check after first login: Settings → Audit log should show your real public IP for the
login event. If it shows a Docker-internal address instead, client IPs are not being
forwarded through the proxy chain and the per-IP login rate limit is effectively
shared by all clients; fix the forwarded-header configuration before relying on it.

## What is and is not protected

| Path | Edge (Access) | Application |
|---|---|---|
| `/` (SPA) | login required | static files only |
| `/api/v1/*` | login required | session cookie + CSRF (or agent token for the two agent endpoints) |
| `/api/v1/stream` (WebSocket) | login required | session cookie + Origin check |
| `/graphql` | login required | session cookie + CSRF; introspection and GraphiQL off in production |
| Prometheus metrics | not routable | separate internal listener, not behind nginx |
| PostgreSQL, Redis | not routable | internal Docker networks |
| OpenAPI docs | login required | disabled in production |

Not implemented: the application does not validate the `Cf-Access-Jwt-Assertion`
header. Anyone who can reach `web:8080` directly (i.e. local users on `observe-host`)
skips the edge layer and faces only the application login.

## Turning remote access off

Remove `tunnel` from `COMPOSE_PROFILES`, then:

```bash
docker compose up -d --remove-orphans
```

Delete the public hostname (and optionally the tunnel) in the Zero Trust dashboard.

## Alternatives if the zone is not on Cloudflare (or Cloudflare is not wanted)

| Option | How | Hostname | Edge auth | Notes |
|---|---|---|---|---|
| Move the zone to Cloudflare | Change nameservers at the registrar | `observe.example.net` | Cloudflare Access | Then follow this document |
| Tailscale Serve | `tailscale serve --bg 8080` on `observe-host` | `observe-host.<tailnet>.ts.net` (tailnet-only) | Tailnet membership + device auth | Most private: not on the public internet at all. Set `OBSERVENET_PUBLIC_URL`/`ALLOWED_HOSTS` to the ts.net name. Does not give the `example.net` hostname. |
| Tailscale Funnel | `tailscale funnel --bg 8080` | `observe-host.<tailnet>.ts.net` (public) | **None** — only the Netrix login | Public exposure with a single auth layer; not recommended for this data. Custom domains are not supported. |
| VPS reverse proxy + WireGuard | Small VPS with Caddy (Let's Encrypt for `observe.example.net`, A record → VPS) proxying over a WireGuard tunnel that `observe-host` initiates outbound | `observe.example.net` | Add one yourself (e.g. oauth2-proxy or mTLS in Caddy) | You operate and patch the VPS; TLS terminates on infrastructure you control. |
| Router port forward to a local reverse proxy | — | — | — | Not recommended: opens an inbound port to the home network. |

For every alternative: keep `OBSERVENET_BIND=127.0.0.1`, set
`OBSERVENET_PUBLIC_URL` to the exact HTTPS origin users will type, list that host in
`OBSERVENET_ALLOWED_HOSTS`, and re-run the application-layer checks above.

## Files

- `infra/cloudflare/README.md` — token-based vs. locally managed tunnels.
- `infra/cloudflare/config.example.yml` — ingress rules for a locally managed tunnel.

## Tailnet-only access through an existing Caddy

This is an alternative deployment option. It needs no Cloudflare account and exposes
the hostname only to devices on the private network when configured as described. The
hostname resolves to the server's Tailscale address,
so only devices signed in to the tailnet can connect, and Tailscale encrypts the path.

Prerequisites: a Caddy instance on the host (host networking) with TLS configured for
your hostname, and Tailscale on the server.

1. **DNS.** At the registrar, add an `A` record `observe` → the server's Tailscale
   address (the same value the other `*.example.net` service records use). Without it
   the name falls through to the registrar's parking address.
2. **Caddy.** Inside the `*.example.net { … }` block add:

   ```
   @observenet host observe.example.net
   handle @observenet {
           reverse_proxy 127.0.0.1:8080
   }
   ```

   Validate and reload (`caddy validate` / `caddy reload`). If the Caddyfile is
   bind-mounted as a single file, edit it in place rather than replacing it, or the
   container keeps reading the old file.
3. **Netrix.** In `.env`:

   ```
   OBSERVENET_PUBLIC_URL=https://observe.example.net
   OBSERVENET_ALLOWED_HOSTS=observe.example.net,localhost,127.0.0.1
   ```

   then `docker compose up -d`. With an `https://` public URL the session cookies are
   `Secure`, so sign-in over a plain `http://` address other than `localhost` stops
   working; use the hostname.

Caddy forwards the original `Host` header and upgrades WebSockets on its own, which is
what the app's trusted-host and WebSocket Origin checks need. The web container stays
bound to loopback; nothing else has to be published.

Trade-offs: every tailnet device that can reach the server can reach the login page (the
app's own authentication is the only gate), and collectors on machines outside the tailnet
cannot report in.
