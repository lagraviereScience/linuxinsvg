#!/usr/bin/env bash
# Run tests/perf/benchmark.mjs in the pinned Playwright container.
# ENGINE=chromium|firefox, RUNS=n, SVG_URL=... (default: local file, no network)
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE="mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe"
docker run --rm --init --ipc=host --network none \
  -u "$(id -u):$(id -g)" -e HOME=/tmp \
  -e ENGINE="${ENGINE:-chromium}" -e RUNS="${RUNS:-3}" -e SVG_URL="${SVG_URL:-}" \
  -v "$repo:/work:ro" -w /work "$IMAGE" node tests/perf/benchmark.mjs
