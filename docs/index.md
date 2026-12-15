# Introduction

**Linux in SVG** is a complete Linux virtual machine distributed as one SVG
file. Open `linux.svg` in a desktop browser and an emulated 32-bit PC boots a
real Linux 6.8.12 kernel, mounts a real Debian 13.8 root file system and logs
you in as root on a serial console drawn with SVG text.

Nothing runs on a server except, optionally, a small network relay: the
processor, memory, devices, kernel and every userspace program execute inside
your browser tab, in WebAssembly. The SVG file carries everything needed to
boot, so a downloaded copy works offline.

![Architecture overview](diagrams/architecture.svg)

## Who these pages are for

- **If you want to try it**, press *Launch Linux* on the homepage, wait a few
  seconds, click the console and type. [Standalone SVG usage](13-standalone-svg-usage.md)
  explains downloading the file, opening it offline and the browser
  requirements; [Troubleshooting](18-troubleshooting.md) covers common
  problems.
- **If you want to understand or rebuild it**, read the chapters in order.
  They describe the actual implementation, file by file, and every number in
  them was measured on the published build.

## Chapters

1. [Project objectives](01-project-objectives.md)
2. [Architecture overview](02-architecture-overview.md)
3. [How SVG execution works](03-svg-execution.md)
4. [WebAssembly architecture](04-webassembly-architecture.md)
5. [x86 emulation](05-x86-emulation.md)
6. [Linux kernel](06-linux-kernel.md)
7. [Debian root filesystem](07-debian-root-filesystem.md)
8. [Boot process](08-boot-process.md)
9. [Networking architecture](09-networking-architecture.md)
10. [Browser compatibility](10-browser-compatibility.md)
11. [Security model](11-security-model.md)
12. [Performance considerations](12-performance-considerations.md)
13. [Standalone SVG usage](13-standalone-svg-usage.md)
14. [Building the project locally](14-building-locally.md)
15. [Reproducible build instructions](15-reproducible-builds.md)
16. [Docker deployment](16-docker-deployment.md)
17. [Configuration](17-configuration.md)
18. [Troubleshooting](18-troubleshooting.md)
19. [Known limitations](19-known-limitations.md)
20. [Dependencies and licensing](20-dependencies-and-licensing.md)
21. [Development roadmap](21-development-roadmap.md)

Architecture decision records and research notes are listed at the end of the
navigation.
