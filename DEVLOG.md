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
