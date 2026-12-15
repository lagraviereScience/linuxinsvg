#!/usr/bin/env bash
# Run the Playwright browser tests in the pinned Playwright container.
# Extra arguments are passed to "playwright test" (e.g. --project=firefox).
# SVG_URL overrides the target (default: the locally built file).
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE="mcr.microsoft.com/playwright:v1.66.0-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe"
mkdir -p "$repo/test-results"
docker run --rm --init --ipc=host \
  ${PLAYWRIGHT_NETWORK:+--network "$PLAYWRIGHT_NETWORK"} \
  -u "$(id -u):$(id -g)" -e HOME=/tmp \
  -e SVG_URL="${SVG_URL:-}" -e SITE_URL="${SITE_URL:-}" -e OFFLINE="${OFFLINE:-}" \
  -v "$repo:/work:ro" -v "$repo/test-results:/work/test-results" \
  -w /work "$IMAGE" \
  npx playwright test "$@"
