#!/usr/bin/env bash
# Download the pinned SeaBIOS and VGA BIOS images and verify their SHA-256.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
out="$repo/build/bios"
mkdir -p "$out"
grep -v '^#' "$repo/emulator/bios.lock" | while read -r sum file url; do
  [ -n "$sum" ] || continue
  if ! echo "$sum  $out/$file" | sha256sum -c --status - 2>/dev/null; then
    curl -fsSL --retry 3 -o "$out/$file.part" "$url"
    mv "$out/$file.part" "$out/$file"
  fi
  echo "$sum  $out/$file" | sha256sum -c -
done
