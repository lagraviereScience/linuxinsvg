#!/usr/bin/env bash
# Build the production images, tagged <version>-<commit> and latest.
# Requires build/svg/linux.svg (make svg).
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo"
[ -f build/svg/linux.svg ] || { echo "build/svg/linux.svg is missing: run make svg" >&2; exit 1; }
version="$(node -p 'require("./package.json").version')"
commit="$(git rev-parse --short=12 HEAD)"
tag="$version-$commit"
docker build --pull=false -t "linuxinsvg-web:$tag" -t linuxinsvg-web:latest \
  --build-arg VERSION="$version" --build-arg COMMIT="$commit" .
docker build --pull=false -t "linuxinsvg-relay:$tag" -t linuxinsvg-relay:latest relay
echo "WEB_IMAGE=linuxinsvg-web:$tag"
echo "RELAY_IMAGE=linuxinsvg-relay:$tag"
