#!/usr/bin/env bash
# Build the Debian 13 (trixie) i386 root file system as a tarball, with
# mmdebstrap inside a Debian container. Output: build/rootfs/rootfs.tar
#
# Reproducibility: packages come from a fixed snapshot.debian.org timestamp,
# and SOURCE_DATE_EPOCH pins file timestamps.
set -euo pipefail

SNAPSHOT="${DEBIAN_SNAPSHOT:-20261213T000000Z}"
SUITE=trixie
ARCH=i386
# debian:trixie-slim as of 2026-12-14, pinned by digest.
BUILDER_IMAGE="${BUILDER_IMAGE:-debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0}"
SOURCE_DATE_EPOCH="${SOURCE_DATE_EPOCH:-1797120000}" # 2026-12-13T00:00:00Z

repo="$(cd "$(dirname "$0")/../.." && pwd)"
out="$repo/build/rootfs"
mkdir -p "$out"
packages="$(grep -v '^\s*#' "$repo/linux/rootfs/packages.txt" | xargs | tr ' ' ',')"

image="$(docker build -q - <<DOCKERFILE
FROM $BUILDER_IMAGE
RUN apt-get update && apt-get install -y --no-install-recommends \
      mmdebstrap arch-test ca-certificates debian-archive-keyring && rm -rf /var/lib/apt/lists/*
DOCKERFILE
)"

# mmdebstrap's "root" mode needs CAP_SYS_ADMIN to mount /proc and /sys in
# its build chroot. The container has no network access beyond the archive
# downloads and no host mounts other than the output directory and overlay.
docker run --rm \
  --cap-add SYS_ADMIN --cap-add SYS_CHROOT --security-opt apparmor=unconfined \
  -e SOURCE_DATE_EPOCH="$SOURCE_DATE_EPOCH" \
  -v "$repo/linux/rootfs/overlay:/overlay:ro" \
  -v "$out:/out" \
  "$image" \
  mmdebstrap \
    --mode=root --variant=minbase --architectures="$ARCH" \
    --include="$packages" \
    --dpkgopt=/overlay/etc/dpkg/dpkg.cfg.d/90-linuxsvg-nodoc \
    --aptopt=/overlay/etc/apt/apt.conf.d/90-linuxsvg \
    --customize-hook='cp -r --no-preserve=mode,ownership /overlay/. "$1"/' \
    --customize-hook='cd /overlay && find . -type d -exec chmod 755 "$1"/{} \; && find . -type f -exec chmod 644 "$1"/{} \; && chmod 755 "$1"/usr/local/sbin/* && chmod 700 "$1"/root && chmod 755 "$1"' \
    --customize-hook='rm -f "$1"/etc/apt/sources.list' \
    --customize-hook='chroot "$1" passwd -d root >/dev/null' \
    --customize-hook='chroot "$1" sh -c "echo \"$(date -u -d @$SOURCE_DATE_EPOCH +%Y-%m-%d) snapshot '"$SNAPSHOT"'\" > /etc/linuxsvg-build"' \
    --customize-hook='rm -rf "$1"/var/lib/apt/lists/* "$1"/var/cache/apt/*.bin "$1"/var/cache/apt/archives/*.deb "$1"/var/log/*.log "$1"/var/cache/ldconfig/aux-cache' \
    --customize-hook='find "$1"/usr/share/doc -mindepth 2 ! -name copyright ! -type d -delete; find "$1"/usr/share/locale -mindepth 1 -maxdepth 1 ! -name locale.alias -exec rm -rf {} +; rm -rf "$1"/usr/share/man/* "$1"/usr/share/info/*' \
    "$SUITE" /out/rootfs.tar \
    "deb http://snapshot.debian.org/archive/debian/$SNAPSHOT $SUITE main" \
    "deb http://snapshot.debian.org/archive/debian/$SNAPSHOT $SUITE-updates main" \
    "deb http://snapshot.debian.org/archive/debian-security/$SNAPSHOT $SUITE-security main"

docker run --rm -v "$out:/out" "$BUILDER_IMAGE" chown "$(id -u):$(id -g)" /out/rootfs.tar
ls -l "$out/rootfs.tar"
tar -xOf "$out/rootfs.tar" ./etc/debian_version > "$out/debian_version"
echo "Debian $(cat "$out/debian_version")"
