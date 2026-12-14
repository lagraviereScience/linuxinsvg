# ADR 0001: Emulator architecture

- Status: accepted
- Date: 2026-12-14

## Context

The deliverable is one SVG file that boots a real Linux kernel and a real
Debian userspace in a browser, with no server-side VM, no external scripts and
no additional downloads. The SVG must also work when opened from disk
(`file://`), where the document is not cross-origin isolated, cannot set HTTP
headers and has an opaque (`null`) origin.

## Options considered

| Option | Guest | How it runs | Fit |
| --- | --- | --- | --- |
| **v86** | x86 (i386, SSE2) | Interpreter plus an x86→WebAssembly JIT, single thread | Boots stock Linux, has virtio-9p, virtio-net, serial, a WISP network back end and an in-memory file-system API. No SharedArrayBuffer needed. BSD-2-Clause. |
| QEMU compiled to WebAssembly (qemu-wasm, container2wasm) | x86_64, RISC-V, ARM | TCG retargeted to Wasm, multi-threaded through Emscripten pthreads | Needs `SharedArrayBuffer`, so COOP/COEP headers. Impossible for a file opened from disk; binaries are tens of MiB larger; GPL-2. |
| TinyEMU (JSLinux) | RISC-V, x86 | RISC-V interpreter in Wasm; its x86 mode is KVM-only | Would not satisfy "x86 emulated in WebAssembly". Debian RISC-V on an interpreter is slower than v86's JIT. |
| Bochs / Box86 in Wasm | x86 | Interpreter only | Much slower than a JIT; no maintained browser network or 9p integration. |
| Custom emulator | any | — | Months of work for a worse result. |
| Remote VM streamed to the page | any | Server-side | Explicitly forbidden. |

## Decision

Use **v86** (npm `v86@0.5.494`, commit `3d290f2`) as the CPU and device
emulator, compiled to WebAssembly by its upstream build. Everything around it
is this project's own code:

- **Kernel**: Linux 6.8.12 from kernel.org, built for i386 with a minimal,
  version-controlled configuration (`linux/kernel/linuxsvg.config`). Serial
  console, virtio-PCI, virtio-net, 9p over virtio, no block layer, no VGA
  console.
- **Root filesystem**: Debian 13.8 (trixie) i386, built with `mmdebstrap`
  from a pinned `snapshot.debian.org` timestamp, then packed into a
  content-addressed image (JSON index plus deduplicated file blobs) compressed
  with zstd.
- **Boot**: no initramfs. The kernel mounts the 9p share directly as `/`
  (`root=linuxsvg rootfstype=9p`), and `tini` runs this project's init script
  as PID 1.
- **File system back end**: a storage object plugged into v86's 9p layer that
  serves file contents straight out of the decompressed image.
- **Terminal**: the serial port, parsed by `@xterm/headless` and drawn with a
  small SVG renderer of our own.
- **Networking**: v86's virtio-net and user-space TCP/IP, connected to this
  project's own WISP relay and DNS-over-HTTPS endpoint, with strict
  destination, rate and resource limits.
- **Packaging**: a Node.js build script that embeds every binary in the SVG as
  1 MiB Base64 chunks with SHA-256 checksums.

## Consequences

- The VM is 32-bit x86: Debian 13 still publishes i386 packages, but no
  longer provides an i386 kernel or installer. That is why this project builds
  its own kernel.
- Performance is bounded by a single-threaded JIT: expect seconds for
  commands that take milliseconds natively.
- The artifact works from `file://` because nothing depends on cross-origin
  isolation, workers loaded from URLs, or HTTP headers.
