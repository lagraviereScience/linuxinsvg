# Dependencies and licensing

## This project

The source code in this repository is released under the
[MIT licence](../LICENSE).

## Components inside linux.svg

| Component | Version | Licence | Origin | Role |
| --- | --- | --- | --- | --- |
| v86 (`libv86.js`, `v86.wasm`) | 0.5.494 (commit 3d290f2) | BSD-2-Clause | npm package `v86` | x86 emulator and JIT |
| xterm.js headless | 6.0.0 | MIT | npm package `@xterm/headless` | Terminal escape-sequence parser and buffer |
| SeaBIOS, VGA BIOS | from v86 commit 3d290f2 | LGPL-3.0 | v86 repository, `bios/` | PC firmware |
| Linux | 6.8.12 | GPL-2.0-only | kernel.org | Kernel |
| Debian packages | Debian 13.8 (snapshot 20261213T000000Z) | Various free licences (GPL, LGPL, BSD, MIT, Expat, …) | deb.debian.org via snapshot.debian.org | Userspace |

The full notices required by the BSD and MIT licences are embedded in every
`linux.svg` as an XML comment (from
[`packaging/svg/NOTICES.txt`](../packaging/svg/NOTICES.txt)) and repeated in
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

## Corresponding source

The SVG distributes GPL and LGPL binaries. Their complete corresponding
source is available as follows:

- **Linux**: the unmodified kernel.org tarball (SHA-256 in
  [Linux kernel](06-linux-kernel.md)) plus `linux/kernel/linuxsvg.config` and
  `linux/kernel/build-kernel.sh` in this repository. The effective
  configuration is also in the VM at `/proc/config.gz`.
- **Debian packages**: unmodified Debian binaries; source packages for the
  exact versions are on `snapshot.debian.org` (timestamp
  `20261213T000000Z`). Inside the VM, `dpkg -l` lists them, and each
  package's licence is in `/usr/share/doc/<package>/copyright`.
- **SeaBIOS**: built by the v86 project from upstream SeaBIOS; source at
  `https://review.coreboot.org/seabios.git` and in the v86 repository at the
  pinned commit.

## Build and server dependencies (not distributed in the SVG)

| Component | Licence | Use |
| --- | --- | --- |
| mmdebstrap | MIT | Root file system build |
| marked | MIT | Website Markdown rendering |
| ws | MIT | Relay WebSocket server |
| Node.js | MIT | Build scripts, relay runtime |
| nginx | BSD-2-Clause | Web server |
| Playwright | Apache-2.0 | Browser tests |
| zstd | BSD-3-Clause or GPL-2.0 | Root file system compression |

## Trademarks

Linux® is the registered trademark of Linus Torvalds. Debian is a registered
trademark of Software in the Public Interest, Inc. This project is not
affiliated with either, nor with the v86 project or the reference project.
