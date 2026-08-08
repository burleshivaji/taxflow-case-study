#!/usr/bin/env bash
# Serve the built site at http://localhost:5190
[ -d "$HOME/.local/node-v20.18.1/bin" ] && export PATH="$HOME/.local/node-v20.18.1/bin:$PATH"
cd "$(dirname "$0")/frontend" || exit 1
npx --yes vite preview --host 0.0.0.0 --port 5190 --strictPort
