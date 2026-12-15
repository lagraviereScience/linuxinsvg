# Reproducible build instructions

## What is pinned

| Input | Pin | Where |
| --- | --- | --- |
| Linux source | Version 6.8.12 and the tarball's SHA-256 | `linux/kernel/build-kernel.sh` |
| Kernel configuration | `tinyconfig` + fragment | `linux/kernel/linuxsvg.config` |
| Kernel build environment | `debian:trixie-slim` by digest, fixed `KBUILD_BUILD_USER`, `KBUILD_BUILD_HOST`, `KBUILD_BUILD_TIMESTAMP` | `build-kernel.sh` |
| Debian packages | `snapshot.debian.org` timestamp `20261213T000000Z` | `linux/rootfs/build-rootfs.sh` (`DEBIAN_SNAPSHOT`) |
| Root file system build environment | `debian:trixie-slim` by digest | `build-rootfs.sh` |
| File timestamps | `SOURCE_DATE_EPOCH=1797120000` | `build-rootfs.sh` |
| v86, xterm.js, marked, Playwright | Exact versions with integrity hashes | `package.json`, `package-lock.json` |
| Relay dependency (`ws`) | Exact version with integrity hash | `relay/package-lock.json` |
| BIOS images | SHA-256 and the v86 commit they come from | `emulator/bios.lock` |
| Runtime images | `node:22-alpine`, `nginx-unprivileged:1.31.7-alpine` by digest | `Dockerfile`, `relay/Dockerfile` |
| Browser test environment | Playwright image by digest | `scripts/test-browser.sh` |

## Determinism

- **Kernel**: with the pinned inputs, two builds produce the same
  `bzImage` bytes except for anything the toolchain embeds from the build
  directory; the fixed build user, host and timestamp remove the usual
  sources of difference.
- **Root file system**: the same snapshot yields the same package versions
  and contents. mmdebstrap writes a deterministic tarball when
  `SOURCE_DATE_EPOCH` is set; files created by maintainer scripts at build
  time (for example `/etc/machine-id` placeholders, the ld.so cache) can
  still differ between builds.
- **LXFS image**: deterministic for a given tarball (sorted paths, content
  hashes, zstd level 19).
- **SVG**: deterministic for given inputs, except the build date and the Git
  commit recorded in its metadata. Set `SOURCE_DATE_EPOCH` to fix the date.

The manifest written next to the SVG (`build/svg/manifest.json`, published as
`/manifest.json`) records the SHA-256 of the file and of every embedded
resource, so two builds can be compared resource by resource.

## Rebuilding a release exactly

1. Check out the commit named in the SVG's metadata (`<lx:build commit=…>`)
   or in `/manifest.json`.
2. Use the same `DEBIAN_SNAPSHOT` and `SOURCE_DATE_EPOCH` (the defaults in
   the scripts at that commit).
3. Run `make all`.
4. Compare `build/svg/manifest.json` with the published one.

## Updating pins

- Debian point release or security updates: change `DEBIAN_SNAPSHOT` to a
  newer snapshot timestamp and rebuild.
- Kernel: change `KERNEL_VERSION` and `KERNEL_SHA256` (from kernel.org's
  signed `sha256sums.asc`), then check the fragment warnings the build prints.
- v86: update the npm version, then `emulator/bios.lock` to the BIOS files of
  the matching commit.
