# Linux in SVG

A complete Linux virtual machine, running directly in your browser and
distributed as a single SVG file.

**Try it:** <https://linuxsvg.lagraviere.science> → *Launch Linux*, or open
<https://linuxsvg.lagraviere.science/linux.svg> directly.
**Documentation:** <https://linuxsvg.lagraviere.science/docs/> (source in [`docs/`](docs/)).

`linux.svg` (47 MB) contains an x86 PC emulator compiled to WebAssembly
(v86), PC firmware (SeaBIOS), a Linux 6.8.12 kernel built from kernel.org
sources, and a Debian 13.8 (trixie, i386) root file system. Opened in a
desktop browser, it boots to a root shell in about 7 seconds, entirely inside
the tab. It works offline; with network access, the VM reaches the web
through a restricted relay, so `apt update && apt install vim` works.

```text
root@linuxsvg:~# uname -a
Linux linuxsvg 6.8.12 #1 2026-12-14 i686 GNU/Linux
root@linuxsvg:~# cat /etc/debian_version
13.8
```

## How it works

![Architecture](docs/diagrams/architecture.svg)

1. **The SVG is a document with scripts.** When a browser opens it directly
   (not as an `<img>`), its inline scripts run. They decode the binaries
   embedded as Base64 in `<lx:data>` elements and check their SHA-256 digests.
2. **v86 emulates a 32-bit PC.** Its Rust core, compiled to WebAssembly,
   interprets x86 code and JIT-compiles hot code to new WebAssembly modules.
3. **Linux boots from a 9p root file system.** The Debian tree is packed as
   an LXFS image: a v86 `fs2json` index plus content-addressed file data in
   zstd chunks, decompressed on demand by v86's own decoder.
4. **The serial console is drawn as SVG text.** xterm.js parses the escape
   sequences; this project's renderer draws the 80×24 grid; a key map turns
   keystrokes into terminal input.
5. **Networking uses WISP.** v86's user-space TCP/IP stack sends each guest
   TCP connection over a WebSocket to this project's relay, which only
   connects to public IPv4 addresses on ports 80 and 443, with rate,
   bandwidth and time limits. DNS goes through the relay's DNS-over-HTTPS
   endpoint.

Details: [architecture overview](docs/02-architecture-overview.md),
[decision record](docs/architecture/adr-0001-emulator-architecture.md),
[analysis of the reference project](docs/architecture/reference-analysis.md).

## Repository layout

| Path | Contents |
| --- | --- |
| [`linux/kernel/`](linux/kernel/) | Kernel configuration fragment and Docker build script |
| [`linux/rootfs/`](linux/rootfs/) | Debian package list, overlay (init script, APT settings) and mmdebstrap build |
| [`emulator/`](emulator/) | Pinned SeaBIOS/VGA BIOS images (v86 comes from npm) |
| [`packaging/rootfs/`](packaging/rootfs/) | Root file system tarball → LXFS image |
| [`packaging/svg/`](packaging/svg/) | SVG template, runtime (boot controller, terminal, keyboard, LXFS reader), assembler, notices |
| [`relay/`](relay/) | WISP relay and DNS-over-HTTPS endpoint (Node.js) |
| [`website/`](website/) | Website templates, assets and static generator |
| [`docs/`](docs/) | Technical documentation (published on the website) |
| [`deploy/`](deploy/) | nginx configuration, network creation, Portainer deployment |
| [`tests/`](tests/) | Unit, Node.js boot and Playwright browser tests |
| [`DEVLOG.md`](DEVLOG.md) | Development log |

## Build

Requirements: x86-64 Linux, Docker, Node.js 22, Python 3, zstd, GNU Make.

```sh
make deps      # pinned npm dependencies
make all       # BIOS, kernel (Docker), Debian rootfs (Docker), LXFS image, linux.svg, website
```

Outputs: `build/svg/linux.svg`, `build/svg/manifest.json`, `website/dist/`.
Individual steps: `make bios kernel rootfs image svg site`. See
[building locally](docs/14-building-locally.md) and
[reproducible builds](docs/15-reproducible-builds.md).

`linux.svg` is a build artifact and is not committed: it is reproducible from
the repository, and 47 MB per rebuild would bloat the history.

## Run

Open `build/svg/linux.svg` in Chrome, Edge or Firefox (*File → Open*).
Fragment options: `#net=off`, `#relay=wisps://host/path/`, `#doh=host`.

## Test

```sh
make test           # unit tests, SVG artifact checks, relay tests
make test-boot      # boot under Node.js, run uname/os-release/ls/pwd/ps/df
make test-browser   # Chromium, Firefox and WebKit from file:// (Playwright in Docker)
OFFLINE=1 PLAYWRIGHT_NETWORK=none scripts/test-browser.sh tests/browser/offline.spec.mjs
SVG_URL=https://linuxsvg.lagraviere.science/linux.svg scripts/test-browser.sh tests/browser/network.spec.mjs
```

## Docker and deployment

```sh
make svg
scripts/build-images.sh                    # linuxinsvg-web and linuxinsvg-relay, tagged <version>-<commit>
deploy/create-network.sh                   # linuxsvg_ingress + live Traefik attachment
deploy/portainer-deploy.py --web-image linuxinsvg-web:<tag> --relay-image linuxinsvg-relay:<tag>
```

The Compose stack `proglinuxinsvg` ([`compose.yaml`](compose.yaml)) runs both
containers read-only, unprivileged and without published ports behind
Traefik. See [Docker deployment](docs/16-docker-deployment.md) and
[security model](docs/11-security-model.md).

## Licence

Project code: [MIT](LICENSE). `linux.svg` also contains v86 (BSD-2-Clause),
xterm.js (MIT), SeaBIOS (LGPL-3.0), Linux (GPL-2.0) and Debian packages
(various free licences): see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
and [dependencies and licensing](docs/20-dependencies-and-licensing.md).
