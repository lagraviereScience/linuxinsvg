# Changelog

All notable changes are listed here. The project follows
[Semantic Versioning](https://semver.org/).

## 0.1.0 — 2026-12-15

First release.

- Linux 6.8.12 for i386, built from kernel.org sources with a minimal
  configuration (serial console, virtio, 9p root, no block layer).
- Debian 13.8 (trixie) i386 root file system built with mmdebstrap from a
  pinned snapshot, with APT pointed at the live Debian mirrors.
- LXFS: content-addressed root file system image with on-demand zstd
  decompression through v86's built-in decoder.
- `linux.svg`: a 47 MB standalone SVG embedding SeaBIOS, v86 0.5.494,
  xterm.js 6.0.0, the kernel and the root file system, with SHA-256
  verification, an SVG terminal, keyboard support, pause, restart and a
  network toggle. Boots offline.
- Network relay: WISP v1 and DNS over HTTPS, restricted to outbound TCP 80
  and 443 to public IPv4 addresses, with origin, session, rate, bandwidth and
  time limits and privacy-preserving logs.
- Website with homepage and documentation, Docker images, Compose stack
  `proglinuxinsvg`, Portainer deployment behind Traefik at
  https://linuxsvg.lagraviere.science.
