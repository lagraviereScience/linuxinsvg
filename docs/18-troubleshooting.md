# Troubleshooting

## The page shows "This SVG is a Linux computer" and nothing happens

The file is being displayed as an image, or JavaScript is disabled. Open it
directly in a browser tab (not an image viewer, not `<img>`), and allow
scripts for the site.

## "Embedded resource … is truncated" or "… is corrupt"

The download was interrupted or the file was modified. Download it again and
compare its SHA-256 with `https://linuxsvg.lagraviere.science/manifest.json`.

## "This browser does not support WebAssembly"

WebAssembly is disabled (some hardened browser profiles turn it off, for
example `javascript.options.wasm` in Firefox or enterprise policies). Enable it
or use another browser.

## The tab is slow, or the browser warns about memory

The VM needs about 1 GB. Close other heavy tabs. Very old or low-memory
devices may not be able to run it.

## Keys do not reach the shell

Click inside the console first. Browser shortcuts (Ctrl+T, Ctrl+W, Ctrl+L in
some browsers) are taken by the browser before the page sees them; use the
terminal equivalents (`clear` instead of Ctrl+L) where needed. AltGr
characters are supported.

## `apt update` fails or networking says "unreachable"

- The footer shows the network state: `connected`, `connecting`,
  `unreachable`, or `disabled`.
- `unreachable`: the relay cannot be reached (offline, a firewall that blocks
  WebSockets, or a browser extension). v86 retries every 10 seconds.
- Corporate proxies that do not allow WebSockets break networking.
- Only TCP ports 80 and 443 to public servers are available; `ssh`, `git://`
  and other ports are refused by design.
- Each visitor may hold 3 relay sessions; close other tabs running the VM.

## A command seems to hang

Emulation is slow; give it time. `apt install` of a mid-sized package takes
minutes. Ctrl+C interrupts the foreground program.

## Running the tests

```sh
make test                     # unit and relay tests
make test-browser             # boots linux.svg in Chromium, Firefox and WebKit
OFFLINE=1 PLAYWRIGHT_NETWORK=none scripts/test-browser.sh tests/browser/offline.spec.mjs
SVG_URL=https://linuxsvg.lagraviere.science/linux.svg scripts/test-browser.sh tests/browser/network.spec.mjs
```

Failures leave screenshots and traces in `test-results/artifacts/`.

## Deployment

| Symptom | Check |
| --- | --- |
| 404 from Traefik | `docker inspect traefik` lists `linuxsvg_ingress`? If not, `deploy/create-network.sh` re-attaches it live; Traefik's stack definition must keep its `linuxsvg_ingress` entry |
| 502/504 | `deploy/portainer-deploy.py --status`; container health; `docker logs linuxinsvg-web` |
| Networking fails only in production | `docker logs linuxinsvg-relay` (session and denial events); `curl https://linuxsvg.lagraviere.science/dns-query?dns=…` |
| Certificate errors | Traefik's logs for the `myresolver` ACME challenge; DNS must point to the host |
