# Debian root filesystem

## What it is

A genuine Debian 13.8 (trixie) installation for the i386 architecture, built
from official Debian packages. `cat /etc/os-release` inside the VM shows
`DEBIAN_VERSION_FULL=13.8`; `dpkg -l` lists every package with its Debian
version.

## Construction

`linux/rootfs/build-rootfs.sh` runs `mmdebstrap` in a pinned
`debian:trixie-slim` container:

| Setting | Value |
| --- | --- |
| Variant | `minbase` (Essential packages and APT) |
| Architecture | `i386` (built on amd64; i386 binaries run natively on an x86-64 host, so no QEMU user emulation is needed) |
| Mirror | `snapshot.debian.org`, timestamp `20261213T000000Z` (main, updates and security) |
| Extra packages | `linux/rootfs/packages.txt`: tini, iproute2, iputils-ping, procps, psmisc, ca-certificates, curl, wget, netcat-openbsd, less, nano |
| Timestamps | `SOURCE_DATE_EPOCH=1797120000` (2026-12-13) |
| Output | `build/rootfs/rootfs.tar` (about 105 MB) |

The snapshot mirror makes the package set reproducible: the same timestamp
always yields the same package versions. Inside the VM, APT points at the
live Debian mirrors instead (`deb.debian.org`), so `apt update` sees current
packages.

## Customisations

The overlay in `linux/rootfs/overlay/` adds:

| File | Purpose |
| --- | --- |
| `/usr/local/sbin/linuxsvg-init` | System initialisation and the login loop ([Boot process](08-boot-process.md)) |
| `/etc/apt/sources.list.d/debian.sources` | `trixie`, `trixie-updates`, `trixie-security` from deb.debian.org, signed by the Debian archive keyring |
| `/etc/apt/apt.conf.d/90-linuxsvg` | No recommends or suggests, no translations, no pdiffs, longer timeouts |
| `/etc/dpkg/dpkg.cfg.d/90-linuxsvg-nodoc` | Skip documentation, info pages and translations of packages installed later (copyright files are kept) |
| `/etc/resolv.conf`, `/etc/hosts`, `/etc/hostname` | `nameserver 192.168.86.1`, host name `linuxsvg` |
| `/etc/motd`, `/etc/profile.d/linuxsvg.sh`, `/root/.bashrc` | Welcome text, `TERM`, 80×24 size, prompt and aliases |

The build also removes the APT package lists and caches, manual pages,
documentation (except copyright files) and translations, and makes root's
password empty: the serial console logs root in automatically, and there is
no network service to log in to.

## Packing into an LXFS image

The SVG cannot carry a disk image efficiently: a 9p tree with compressed
contents is smaller and faster. `packaging/rootfs/pack-rootfs.py` converts
the tarball:

1. Walk the tar entries; drop device nodes (the kernel's devtmpfs provides
   `/dev`), turn hard links into regular files.
2. Hash each file's content with SHA-256; identical contents are stored once.
3. Write a v86 `fs2json` version 3 index: for each entry its name, size,
   modification time, mode, owner, group and, for files, the content hash
   (for directories, the children; for symbolic links, the target).
4. Concatenate the unique contents in path order and cut them into chunks of
   about 4 MiB, each compressed independently with `zstd -19`.

```text
"LXFS0001" | u32 header length | header JSON | zstd chunk 0 | zstd chunk 1 | …
header = { format: 1, fs: {version: 3, size, fsroot}, chunks: [[offset, length, rawLength], …],
           files: {sha256: [chunk, offset, length], …}, root: [mode, uid, gid, mtime] }
```

| Measure | Value |
| --- | --- |
| Files (unique contents) | about 3,150 |
| Uncompressed contents | about 104 MB |
| Compressed image | about 31 MB in 27 chunks |

Grouping by path keeps files that are read together (a program and its
libraries) in the same chunks, so booting to a shell decodes about 20 chunks.

## Writes

The image is read-only. When the guest creates or modifies a file, v86's 9p
layer keeps the new content in JavaScript memory; the image is never
modified. That is why a restart returns to the pristine system, and why
installing large packages consumes browser memory.
