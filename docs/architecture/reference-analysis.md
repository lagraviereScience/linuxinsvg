# Analysis of the reference project

The reference project (`https://svglinux.pages.dev/linux.svg`) was downloaded
on 2026-12-14 into a temporary directory outside this repository and
dissected with a small Python script. Nothing from it is reused here; this
page only records what it actually does, because its homepage only lists
headline facts.

## Container format

| Property | Observation |
| --- | --- |
| File size | 114,189,571 bytes, served as `image/svg+xml` |
| Root element | `<svg viewBox="0 0 960 706">` with a static splash screen |
| Scripts | 4 inline `<script><![CDATA[...]]>` blocks |
| Binary data | 113 `<metadata class="rom-...">` elements holding Base64, at most 1 MiB of text each |

Embedded payloads, after Base64 decoding:

| Class | Size | Content |
| --- | --- | --- |
| `rom-bios` | 128 KiB | SeaBIOS image |
| `rom-vga` | 35.5 KiB | Bochs VGA BIOS |
| `rom-kernel` | 9.6 MiB | `bzImage`, Linux 6.8.12, `builder@archlinux #5 PREEMPT_DYNAMIC Sat Aug 31 2024` |
| `rom-wasm` | 1.9 MiB | v86 WebAssembly core |
| `rom-ramdisk` | 1 KiB | `newc` cpio with a single `/svgboot` shell script |
| `rom-root` | 69.5 MiB | gzip, expands to 168.5 MiB |

## Emulator

The second script is the closure-compiled `libv86.js` of the v86 project; the
third is xterm.js (headless parser) wrapped as a global `VT` object. The kernel
build string and the 1 KiB ramdisk show that the kernel is a prebuilt v86
buildroot kernel with a built-in BusyBox initramfs: the ramdisk only adds the
`/svgboot` script, started with `rdinit=/svgboot`.

## Root filesystem

`rom-root` is a 32-bit little-endian length, a v86 "fs2json" version 3 index
of the Debian tree, then the concatenated file contents. The page's loader
parses the JSON, calls `fs.load_from_json()`, then overwrites each inode's
data with a view into the big buffer, using the index's `sha256` field as a
byte offset. The guest mounts that tree over virtio-9p and `switch_root`s into
it, then runs `/svg-init`.

## Terminal

The VM uses the serial port only (`console=ttyS0`). Serial bytes go to the
xterm.js parser; a hand-written renderer redraws 80×24 cells as SVG `<text>`
and `<rect>` runs, once per animation frame. Keyboard events are translated
to escape sequences by a key table, not by xterm.js's DOM input layer.

## Networking

`net_device: {type: "virtio", relay_url: ...}` with v86's built-in user-space
TCP/IP stack. The default relay is `wisps://wisp.mercurywork.shop`, a public
third-party WISP server: every TCP connection the VM opens is carried over a
WebSocket to that operator. DNS goes to Cloudflare DNS-over-HTTPS from the
browser. A second "web" mode replaces TCP with `fetch()` for HTTP only (CORS
applies). The guest uses a static address, `192.168.86.100/24` via
`192.168.86.1`.

## Error handling and lifecycle

Global `error` and `unhandledrejection` handlers show a "could not start"
message on the splash screen. Restart reloads the document. Pause calls
`vm.stop()`/`vm.run()`.

## Consequences for this project

- Confirmed technique: v86 + virtio-9p + serial console is enough for Debian.
- Not adopted: the prebuilt third-party kernel (this project builds Linux
  6.8.12 from kernel.org sources with its own configuration), the BusyBox
  initramfs (the kernel mounts the 9p root directly), the offset-in-`sha256`
  trick (this project plugs a storage back end into v86's file-system layer),
  and the third-party relay (this project ships its own restricted relay).
