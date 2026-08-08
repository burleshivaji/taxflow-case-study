#!/usr/bin/env bash
# Build the static site. Uses whatever node is on PATH.
[ -d "$HOME/.local/node-v20.18.1/bin" ] && export PATH="$HOME/.local/node-v20.18.1/bin:$PATH"
cd "$(dirname "$0")/frontend" || exit 1
[ -d node_modules ] || npm install --no-audit --no-fund --silent
npm run build 2>&1 | tail -30
