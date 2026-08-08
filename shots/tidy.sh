#!/usr/bin/env bash
# The Playwright container installs and writes as root, so it cleans up as root.
DIR="$(cd "$(dirname "$0")" && pwd)"
docker run --rm -v "$DIR":/w -w /w alpine \
  sh -c 'rm -rf /w/out /w/node_modules /w/package-lock.json && echo cleaned'
ls -1 "$DIR"
