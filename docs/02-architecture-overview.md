# Architecture overview

![Components of Linux in SVG](diagrams/architecture.svg)

## Components

| Component | Where | Source in this repository |
| --- | --- | --- |
| SVG document and UI | Browser | `packaging/svg/src/template.svg`, `style.css` |
| Boot controller | Browser | `packaging/svg/src/app.js` |
| Terminal renderer | Browser | `packaging/svg/src/terminal.js` (draws an xterm.js buffer) |
| Keyboard map | Browser | `packaging/svg/src/keyboard.js` |
| Root file system back end | Browser | `packaging/svg/src/lxfs.js` |
| x86 PC emulator | Browser | v86 0.5.494 from npm (`libv86.js`, `v86.wasm`) |
| Firmware | Guest | SeaBIOS and the Bochs VGA BIOS from the v86 repository (`emulator/bios.lock`) |
| Linux kernel | Guest | `linux/kernel/` (configuration fragment and build script) |
| Debian root file system | Guest | `linux/rootfs/` (package list, overlay, build script) |
| Root image packer | Build | `packaging/rootfs/pack-rootfs.py` |
| SVG assembler | Build | `packaging/svg/build-svg.mjs` |
| Website and docs | Server | `website/`, `docs/` |
| Network relay | Server | `relay/` |
| Deployment | Server | `Dockerfile`, `relay/Dockerfile`, `compose.yaml`, `deploy/` |

## Data flow at run time

1. The browser parses `linux.svg`. Inline scripts draw the status screen and
   wait until the document is fully parsed.
2. The boot controller decodes the Base64 parts (`<lx:data>` elements) into
   five byte arrays and verifies their SHA-256 digests against the build
   manifest embedded in the same file.
3. v86 is instantiated with SeaBIOS, the kernel, a serial port, a virtio-9p
   device and, when networking is on, a virtio-net card.
4. The LXFS index (the whole Debian directory tree, without file contents) is
   loaded into v86's 9p file system; file contents stay compressed until the
   guest reads them.
5. Linux boots with the 9p share as its root file system and starts the
   Debian userspace, which logs root in on `ttyS0`.
6. Bytes written to the serial port are parsed by xterm.js and drawn as SVG
   text; key presses are translated to terminal byte sequences and written to
   the serial port.
7. Guest network packets reach v86's user-space TCP/IP stack, which turns each
   TCP connection into a stream on one WebSocket to the relay and each DNS
   query into a DNS-over-HTTPS request.

## Build pipeline

```text
kernel.org tarball ──► build-kernel.sh (Docker) ──► bzImage ─────────────┐
snapshot.debian.org ─► build-rootfs.sh (Docker) ─► rootfs.tar            │
                         pack-rootfs.py ──────────► rootfs.lxfs ─────────┤
npm (v86, xterm.js) ────────────────────────────► libv86.js, v86.wasm ──┤
v86 repository (pinned) ─► fetch-bios.sh ─────────► seabios.bin, vgabios ┤
                                                                         ▼
                                                 build-svg.mjs ──► linux.svg
                                                 website/build.mjs ──► website/dist
```

`make all` runs the whole chain; see [Building the project locally](14-building-locally.md).

## Design principles

- **The file is the product.** Everything the VM needs to boot is in
  `linux.svg`; the website only serves it.
- **Use established components where they are strong**: v86 for x86
  emulation, xterm.js for escape-sequence parsing, Debian for the userspace,
  Linux for the kernel. Everything that connects them is this project's code.
- **Small trusted surface on the server**: a static file server and a relay
  that refuses anything but outbound web traffic to public addresses.
- **Measure, then document**: numbers in these pages come from test runs.
