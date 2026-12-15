# Development log

Concise, chronological notes so the work is easy to follow and resume.

## 2026-12-14 — Phase 1: audit

- Repository created empty on GitHub (`lagraviereScience/linuxinsvg`), local
  repository initialised with a repo-local author identity (`JL` with the
  account's GitHub noreply address).
- Host: 56 cores, 62 GiB RAM, Docker 29.10, Portainer CE 2.45.4 (local
  endpoint id 6), Traefik v3.7.20 in Portainer stack 7. No Emscripten, Rust,
  debootstrap or QEMU on the host: every heavy build step runs in a pinned
  Docker container instead.
- DNS: `linuxsvg.lagraviere.science` already resolves (wildcard) to the host's
  public address.

## 2026-12-14 — Phase 2: reference analysis and architecture

- Downloaded and dissected the reference SVG (outside the repository): v86,
  xterm.js, a prebuilt v86 buildroot kernel 6.8.12, a gzip'd fs2json root
  image, a third-party public WISP relay. Notes in
  `docs/architecture/reference-analysis.md`.
- Chose v86 (no SharedArrayBuffer, works from `file://`), own kernel build,
  9p root without initramfs, own relay. ADR 0001.

## 2026-12-14/15 — Phases 3–4: Linux and the SVG

- Kernel: tinyconfig + fragment. Three boot failures fixed: 9p tag is
  `host9p` (v86 fixed name); `COMPAT_32BIT_TIME` needed (Debian i386 kept
  32-bit time_t, `tini` got ENOSYS); IO-APIC setup crashes under v86's MP
  table, so no APIC.
- Root file system: mmdebstrap minbase from snapshot 20261213T000000Z, 105 MB
  tar. Overlay file modes initially leaked the checkout's umask; now set
  explicitly.
- LXFS image: 4 MiB zstd chunks (31 MB) instead of one gzip stream (41 MB);
  LRU of decoded chunks by bytes (64 MiB). A 6-chunk LRU decoded 460 MiB to
  reach the shell; the byte budget brought it to 77 MiB.
- SVG: two browser-only bugs found by Playwright: control characters in
  xterm.js are illegal XML (escaped), and inline scripts ran before the data
  elements were parsed (now waits for DOMContentLoaded).
- Shell in about 7 s in Chromium and Firefox from `file://`.

## 2026-12-15 — Phases 5–8: networking, website, Docker, deployment

- Relay: WISP v1 + DoH. Tested end to end with the Node harness (`apt
  install vim` in 143 s). Added self-address blocking (hair-pin protection).
- Production CSP for the SVG needed `worker-src blob:` (v86's timer loop) and
  `img-src 'self'` (Firefox's automatic favicon request).
- Network `linuxsvg_ingress` 172.16.33.0/24 created; Traefik attached live
  (`docker network connect`, no restart). Stack 7's file was NOT modified:
  if Traefik is recreated from it, rerun `deploy/create-network.sh`.
- Portainer stack `proglinuxinsvg` (id 201) created on endpoint 6, both
  containers healthy, Let's Encrypt certificate issued.

## 2026-12-15 — Phase 9: validation

- Production (commit 1d0a102): site, docs, SVG, DoH and WISP reachable over
  HTTPS with a Let's Encrypt certificate; containers healthy after
  `docker restart`.
- Browser tests: boot/keyboard/restart pass in Chromium, Firefox and WebKit
  (file://, and HTTP with production headers); offline boot passes in
  Chromium and Firefox with `--network none`; networking passes in Chromium
  and Firefox against production (apt install vim 72 s / 90 s); website tests
  12/12 in three engines.
- Benchmarks (Xeon E5-2680 v4): shell 6.0 s (Chromium) / 6.2 s (Firefox)
  after navigation; details in docs/12-performance-considerations.md.
- Infrastructure check: the 87 containers running before deployment are all
  still running, none unhealthy; Traefik was not restarted; stack 7's
  definition is byte-identical to the pre-deployment backup.

## 2026-12-15 — Traefik attachment persisted

- With the owner's approval, `linuxsvg_ingress` was added to Traefik's stack
  definition (stack 7: external network + service network entry, nothing
  else) and the stack redeployed through Portainer. Traefik was recreated;
  sites were unreachable for about 30 s (01:40:30–01:40:59 CET). Afterwards
  all 40 routed host names answered (200/302/401), the container set was
  unchanged and nothing was unhealthy.
