#!/usr/bin/env bash
# Build the Linux in SVG kernel (Linux 6.8.12, i386) inside a pinned Debian
# container. Output: build/kernel/bzImage and build/kernel/config.
#
# Usage: linux/kernel/build-kernel.sh [cache-dir]
set -euo pipefail

KERNEL_VERSION=6.8.12
KERNEL_SHA256=19b31956d229b5b9ca5671fa1c74320179682a3d8d00fc86794114b21da86039
# debian:trixie-slim as of 2026-12-14, pinned by digest.
BUILDER_IMAGE="${BUILDER_IMAGE:-debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0}"

repo="$(cd "$(dirname "$0")/../.." && pwd)"
cache="${1:-${LINUXSVG_CACHE:-$repo/build/cache}}/kernel"
out="$repo/build/kernel"
mkdir -p "$cache" "$out"

tarball="$cache/linux-$KERNEL_VERSION.tar.xz"
if [ ! -f "$tarball" ]; then
  curl -fL --retry 3 -o "$tarball.part" \
    "https://cdn.kernel.org/pub/linux/kernel/v6.x/linux-$KERNEL_VERSION.tar.xz"
  mv "$tarball.part" "$tarball"
fi
echo "$KERNEL_SHA256  $tarball" | sha256sum -c -

docker run --rm \
  -u "$(id -u):$(id -g)" \
  -e KBUILD_BUILD_USER=linuxsvg -e KBUILD_BUILD_HOST=builder \
  -e KBUILD_BUILD_TIMESTAMP="2026-12-14" \
  -v "$tarball:/src/linux.tar.xz:ro" \
  -v "$repo/linux/kernel/linuxsvg.config:/src/linuxsvg.config:ro" \
  -v "$out:/out" \
  --tmpfs /work:exec,size=4g \
  "$(docker build -q - <<DOCKERFILE
FROM $BUILDER_IMAGE
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential bc bison flex libelf-dev libssl-dev xz-utils cpio \
      perl python3 ca-certificates && rm -rf /var/lib/apt/lists/*
DOCKERFILE
)" bash -euo pipefail -c '
    cd /work
    tar -xJf /src/linux.tar.xz
    cd linux-*
    make -s ARCH=i386 tinyconfig
    scripts/kconfig/merge_config.sh -m -O . .config /src/linuxsvg.config >/dev/null
    make -s ARCH=i386 olddefconfig
    # Report fragment options that did not survive (missing dependencies).
    while IFS= read -r line; do
      case "$line" in CONFIG_*=*) ;; *) continue ;; esac
      key="${line%%=*}"; want="${line#*=}"
      got="$(grep -E "^$key=" .config | cut -d= -f2 || true)"
      [ "$want" = n ] && { [ -z "$got" ] || echo "WARN $key wanted n got $got"; continue; }
      [ "$got" = "$want" ] || echo "WARN $key wanted $want got ${got:-unset}"
    done < /src/linuxsvg.config
    make -s ARCH=i386 -j"$(nproc)" bzImage
    cp arch/x86/boot/bzImage /out/bzImage
    cp .config /out/config
  '
ls -l "$out"
file "$out/bzImage" || true
