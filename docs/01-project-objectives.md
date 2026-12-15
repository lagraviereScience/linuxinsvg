# Project objectives

## Goal

Build, from scratch, a self-contained SVG file that boots a genuine Linux
environment in a web browser, together with the website, documentation,
build pipeline and deployment around it.

The reference that inspired the project, `svglinux.pages.dev`, advertises a
114 MB SVG with Linux 6.8.12, Debian 13.8, x86 emulated in WebAssembly and
networking. Linux in SVG targets the same characteristics with an independent
implementation; [the analysis of the reference](architecture/reference-analysis.md)
records what it actually contains.

## Requirements

| Requirement | How it is met |
| --- | --- |
| Real Linux kernel | Linux 6.8.12 compiled from the kernel.org tarball ([Linux kernel](06-linux-kernel.md)) |
| Real Debian userspace | Debian 13.8 i386 built with mmdebstrap from official packages ([Debian root filesystem](07-debian-root-filesystem.md)) |
| x86 emulated in WebAssembly | v86's interpreter and x86-to-WebAssembly JIT ([x86 emulation](05-x86-emulation.md)) |
| One standalone SVG | All binaries embedded as Base64 with SHA-256 digests ([How SVG execution works](03-svg-execution.md)) |
| Client-side execution | No server-side VM; the optional relay only forwards TCP streams |
| Offline boot | Verified by opening the downloaded file with networking cut off ([Standalone SVG usage](13-standalone-svg-usage.md)) |
| Networking | WISP relay and DNS-over-HTTPS endpoint with abuse limits ([Networking architecture](09-networking-architecture.md)) |
| Public deployment | Docker image and Compose stack behind Traefik ([Docker deployment](16-docker-deployment.md)) |

## Non-goals

- A fast VM. Every guest instruction is emulated; the aim is correctness and
  a usable shell, not native speed.
- Persistence. The machine lives in memory and is discarded on restart.
- A general-purpose proxy. The relay serves the VM's web traffic and refuses
  everything else.
