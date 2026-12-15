# Security model

The SVG is an executable program, not a picture. This page states what it can
do, what the server side can do, and how each is constrained.

## Assets and actors

| Asset | Threat |
| --- | --- |
| The visitor's browser and computer | A malicious or tampered SVG; abuse of browser permissions |
| The visitor's privacy | Collection of terminal contents, keystrokes or browsing data |
| The server and its network | The relay used to reach internal services |
| Third parties on the Internet | The relay used as an anonymous proxy for attacks or abuse |
| The service's availability and bandwidth | Flooding, hotlinking of the 47 MB file |

## The SVG in the browser

- **Sandboxed like any web page.** The VM runs inside the browser's
  JavaScript and WebAssembly sandbox. The guest, even as root, can only reach
  what the emulator exposes: memory, a serial port, a virtio-9p share backed
  by an in-memory image, and a network card connected to the relay. It cannot
  read the visitor's files or other tabs.
- **No permissions requested.** No camera, microphone, location, clipboard
  read (paste is an explicit user action), notifications or storage. The
  served `Permissions-Policy` disables the powerful features outright.
- **Nothing persistent.** No cookies, `localStorage` or IndexedDB are used.
- **Integrity.** Each embedded resource is verified against the SHA-256
  digest recorded at build time before it is executed. This detects
  corruption and truncation; it is not a signature (anyone who can modify the
  file can also modify the digests). Download the file from this site over
  HTTPS, or compare its SHA-256 with `/manifest.json`.
- **No telemetry.** The SVG sends nothing anywhere except the VM's own
  network traffic, when networking is on. Terminal contents and keystrokes
  never leave the tab.

## Content Security Policy

The website and the SVG have separate policies:

| Directive | Website pages | `/linux.svg` |
| --- | --- | --- |
| `default-src` | `'none'` | `'none'` |
| `script-src` | `'self'` (no inline code) | `'unsafe-inline' 'wasm-unsafe-eval'` |
| `worker-src` | (falls back to `'self'`) | `blob:` |
| `style-src` | `'self'` | `'unsafe-inline'` |
| `img-src` | `'self' data:` | `'self' data:` |
| `connect-src` | `'self'` | `https://linuxsvg.lagraviere.science wss://linuxsvg.lagraviere.science` |
| `frame-ancestors` | `'none'` | `'none'` |
| `base-uri`, `form-action` | `'none'` | `'none'` |

The SVG needs inline scripts (a standalone file cannot reference script
files), WebAssembly compilation, and a `blob:` worker for v86's timer loop.
These permissions apply to `/linux.svg` only. `connect-src` limits the VM's
network to this deployment's relay. `eval` and `new Function` are not
allowed and not used.

Other headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
`Cross-Origin-Opener-Policy: same-origin` (site), `X-Frame-Options: DENY`,
HSTS (set by the reverse proxy), and `Cross-Origin-Resource-Policy:
same-origin` on the SVG so other sites cannot embed and hotlink it.

A copy opened from disk runs without any of these headers, like any
downloaded HTML file. That is inherent to the format.

## The relay

The relay is the only component that acts on the network on someone else's
behalf, and it is reachable without authentication, so it is built to be a
poor proxy:

| Control | Default |
| --- | --- |
| Protocols | TCP only (UDP streams refused); DNS only through the DoH endpoint |
| Destination ports | 80 and 443 |
| Destination addresses | Public IPv4 unicast only. Refused: 0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.0.0/24, 192.0.2/24, 192.88.99/24, 192.168/16, 198.18/15, 198.51.100/24, 203.0.113/24, 224/4, 240/4 and other IANA special-purpose blocks; the deployment's own public address (re-resolved every 5 minutes); IPv6 |
| DNS rebinding | Names are resolved by the relay and the checked address is the one connected to |
| Browser origins | `https://linuxsvg.lagraviere.science` and `null` (files opened from disk); other web pages get 403 |
| Sessions | 3 per client address, 200 in total |
| Streams | 48 per session |
| New connections | 300 per minute per client address |
| DNS queries | 600 per minute per client address; one question, standard query, at most 512 bytes |
| Bandwidth | 4 MiB/s per session (downstream), 1 GiB per session |
| Timeouts | 15 s to connect, 2 min idle per stream, 15 min idle per session, 4 h per session |
| Frames | 128 KiB maximum |
| Container | Read-only file system, no capabilities, unprivileged user, 512 MiB memory, 2 CPUs, 128 processes |

Client addresses come from Traefik's `X-Forwarded-For`, trusted only from the
application network.

**What the relay cannot prevent.** Within those limits it does forward web
traffic: someone could script the WISP protocol to fetch public web pages
through it. The port, address, origin and rate limits keep that from being
more useful than an ordinary, slow, rate-limited HTTP proxy, and abuse can be
tracked in the logs by hashed client address. The reverse proxy's CrowdSec
bouncer applies to the relay's routes as to the rest of the site.

## Logging and privacy

| Component | Logged | Not logged |
| --- | --- | --- |
| Web server | Client /24 network, time, method, path, status, size, duration | Full IP address, query strings, user agent, referrer |
| Relay | Session open/close with a client tag (SHA-256 of the address with a random salt that changes every 24 hours), duration, stream count, byte counts, denial reasons and ports | Client addresses, destinations of allowed connections, DNS questions, any payload |

Container logs are rotated (3 × 10 MB per container).

## The server

- No host ports are published; Traefik reaches the containers over a
  dedicated network (`linuxsvg_ingress`, 172.16.33.0/24) that only Traefik
  and this application's two containers join.
- Both containers run read-only, as non-root users, with all Linux
  capabilities dropped and `no-new-privileges`.
- The web container makes no outbound connections. The relay's outbound
  connections are governed by the policy above.
- No secrets exist in the application. The Portainer API token used for
  deployment is read from a file outside the repository by the deployment
  script and is never printed, stored or passed to a container.

## Reporting vulnerabilities

See [SECURITY.md](../SECURITY.md).
