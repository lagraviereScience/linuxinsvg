# Networking architecture

![Networking path](diagrams/networking.svg)

## The problem

A browser tab cannot open raw sockets. The guest kernel, however, speaks
Ethernet through its virtio-net card. Something must turn guest packets into
connections a browser is allowed to make.

## Options considered

| Option | How it works | Verdict |
| --- | --- | --- |
| Ethernet over WebSocket to a switch (v86 `ws://` relay) | Raw frames go to a server that bridges them into a real network | The server sees a full layer-2 client: hard to restrict, needs NAT and filtering per VM |
| `fetch()` back end (v86 `fetch` mode) | v86 parses HTTP requests from guest TCP streams and replays them with `fetch()` | Only plain HTTP, only to servers that send CORS headers; no HTTPS from the guest |
| **WISP over WebSocket** | v86 terminates guest TCP in JavaScript and asks a relay to open one TCP stream per guest connection, multiplexed over one WebSocket | Real TCP, so HTTPS works end to end; the relay sees connection requests and can enforce a policy on each one |

Linux in SVG uses WISP, with a relay written for this project.

## How a connection travels

1. The guest resolves a name: it sends a DNS query to `192.168.86.1`.
   v86's virtual router answers it by sending the query to
   `https://linuxsvg.lagraviere.science/dns-query` (DNS over HTTPS, RFC 8484),
   which the relay forwards to an upstream resolver.
2. The guest opens a TCP connection to the resolved address. v86's router
   completes the TCP handshake itself and sends a WISP `CONNECT` frame
   (destination address and port) over its WebSocket to
   `wss://linuxsvg.lagraviere.science/wisp/`.
3. The relay checks the request against its policy, opens a TCP connection to
   the destination and forwards bytes in both directions as WISP `DATA`
   frames, with WISP flow control (`CONTINUE` frames).
4. When either side closes, the relay sends or receives a `CLOSE` frame.

For HTTPS, the TLS session runs between the guest (curl, APT) and the
destination server; the relay only sees encrypted bytes. For plain HTTP, such
as Debian's default `http://deb.debian.org` mirrors, the relay could read the
traffic. It does not log or store payloads. APT verifies package signatures
regardless of transport.

## What works

| Capability | Status |
| --- | --- |
| DNS resolution (A records) | Yes, through DNS over HTTPS |
| HTTP (port 80) | Yes |
| HTTPS (port 443) | Yes, TLS end to end from the guest |
| `apt update`, `apt install` | Yes (tested with `vim`) |
| Other outbound TCP ports (SSH, SMTP, IRC, databases, git://) | Refused by the relay |
| UDP other than DNS (NTP, QUIC, games) | Not supported |
| ICMP ping | Not forwarded: v86's virtual router answers every echo request itself in under a millisecond, so `ping` always "succeeds" and says nothing about Internet reachability |
| IPv6 | Not supported (IPv4 only, the kernel has no IPv6) |
| Inbound connections / servers reachable from outside | Not possible |
| Bandwidth | Throttled to 4 MiB/s per session, 1 GiB per session |

## The relay

`relay/` is a small Node.js service (one dependency, `ws`):

| Path | Purpose |
| --- | --- |
| `GET /healthz` | Liveness and aggregate counters, no client data |
| `GET, POST /dns-query` | DNS over HTTPS: queries are validated (single question, standard query, at most 512 bytes) and forwarded to the configured upstream resolver |
| `WebSocket /wisp/` | WISP v1 server |

Its policy, limits and logging are described in the
[Security model](11-security-model.md); every limit is configurable
([Configuration](17-configuration.md)).

## Using another relay or none

- The *Network* button restarts the VM without a network card: no traffic
  leaves the browser at all.
- `linux.svg#net=off` starts without networking.
- `linux.svg#relay=wisps://host/path/&doh=host` selects another WISP relay
  and DoH server. When the file is served by this website, its Content
  Security Policy only allows this website's relay; a downloaded copy opened
  from disk has no such policy.
- Without Internet access (offline use), the VM boots normally and network
  operations fail; the footer shows `network unreachable`.
