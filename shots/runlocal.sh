#!/bin/bash
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$DIR/out"
SCRIPT="${1:-localwalk.mjs}"

docker run --rm \
  --add-host=host.docker.internal:host-gateway \
  -e BASE=http://host.docker.internal:5190 \
  -v "$DIR":/work \
  -v "$DIR/out":/out \
  -w /work \
  mcr.microsoft.com/playwright:v1.48.0-jammy \
  sh -c "npm install --silent --no-save --no-audit --no-fund playwright@1.48.0 >/dev/null 2>&1; node $SCRIPT"
