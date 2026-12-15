# Configuration

## Build time

| Setting | Where | Default |
| --- | --- | --- |
| Kernel version and checksum | `KERNEL_VERSION`, `KERNEL_SHA256` in `linux/kernel/build-kernel.sh` | 6.8.12 |
| Kernel options | `linux/kernel/linuxsvg.config` | see [Linux kernel](06-linux-kernel.md) |
| Debian snapshot | `DEBIAN_SNAPSHOT` environment variable | `20261213T000000Z` |
| Extra Debian packages | `linux/rootfs/packages.txt` | 11 packages |
| Files added to the root file system | `linux/rootfs/overlay/` | init, APT and shell settings |
| LXFS chunk size and zstd level | `pack-rootfs.py --chunk-size --level` | 4 MiB, 19 |
| Relay and DoH addresses baked into the SVG | `build-svg.mjs --relay --doh` | `wisps://linuxsvg.lagraviere.science/wisp/`, `linuxsvg.lagraviere.science` |
| Guest memory, kernel command line | `config` object in `packaging/svg/build-svg.mjs` | 512 MiB |
| Build cache | `CACHE` (Make) / `LINUXSVG_CACHE` | `build/cache` |

## In the browser

URL fragment options of `linux.svg`: `#net=off`, `#relay=…`, `#doh=…` (see
[Standalone SVG usage](13-standalone-svg-usage.md)).

## Deployment (stack variables)

Set in Portainer's stack environment or the shell running
`docker compose`:

| Variable | Default | Effect |
| --- | --- | --- |
| `WEB_IMAGE` | `linuxinsvg-web:latest` | Web image tag (set by the deploy script) |
| `RELAY_IMAGE` | `linuxinsvg-relay:latest` | Relay image tag (set by the deploy script) |
| `LINUXSVG_HOST` | `linuxsvg.lagraviere.science` | Public host name (routers, allowed origin, self-blocking) |
| `SELF_EXTRA_HOSTNAMES` | `lagraviere.science` | More names whose addresses the relay refuses |
| `RELAY_BLOCKED_CIDRS` | empty | Extra IPv4 CIDRs the relay refuses |
| `RELAY_ALLOWED_PORTS` | `80,443` | Destination ports |
| `RELAY_MAX_SESSIONS` | `200` | Concurrent sessions in total |
| `RELAY_MAX_SESSIONS_PER_IP` | `3` | Concurrent sessions per client address |
| `RELAY_SESSION_BYTES_PER_SECOND` | `4194304` | Download throttle per session |
| `RELAY_SESSION_BYTES_LIMIT` | `1073741824` | Bytes per session |
| `RELAY_DOH_UPSTREAM` | `https://cloudflare-dns.com/dns-query` | Upstream DNS-over-HTTPS resolver |

## Relay environment (all variables)

The relay reads these directly; the stack maps the variables above onto them.

| Variable | Default |
| --- | --- |
| `PORT`, `HOST` | `8080`, `0.0.0.0` |
| `ALLOWED_ORIGINS` | `https://linuxsvg.lagraviere.science,null` (`none` admits clients without an `Origin` header; for tests only) |
| `TRUSTED_PROXIES` | empty (the stack sets `172.16.33.0/24`) |
| `ALLOWED_PORTS` | `80,443` |
| `BLOCKED_CIDRS` | empty |
| `SELF_HOSTNAMES` | `linuxsvg.lagraviere.science` |
| `MAX_SESSIONS`, `MAX_SESSIONS_PER_IP` | `200`, `3` |
| `MAX_STREAMS_PER_SESSION` | `48` |
| `CONNECTS_PER_MINUTE_PER_IP` | `300` |
| `DNS_QUERIES_PER_MINUTE_PER_IP` | `600` |
| `SESSION_BYTES_LIMIT`, `SESSION_BYTES_PER_SECOND` | `1073741824`, `4194304` |
| `CONNECT_TIMEOUT_MS` | `15000` |
| `STREAM_IDLE_MS`, `SESSION_IDLE_MS`, `SESSION_MAX_MS` | `120000`, `900000`, `14400000` |
| `STREAM_BUFFER` | `128` (WISP flow-control credit, in frames) |
| `MAX_FRAME_BYTES` | `131072` |
| `DOH_UPSTREAM` | `https://cloudflare-dns.com/dns-query` |
| `LOG_LEVEL` | `info` (`debug`, `warn`, `error`) |

## Web server

`deploy/nginx/default.conf`: security headers, the SVG's Content Security
Policy, compression, caching and the per-client download limit (4
concurrent downloads of `linux.svg`). Changing the public host name also
requires updating the SVG policy's `connect-src` there and rebuilding the SVG
with `--relay` and `--doh`.
