#!/bin/bash
# Frontend toolchain in a container (no local node needed).
#   bash fe.sh install   – install dependencies
#   bash fe.sh icons     – verify every Lucide name resolves
#   bash fe.sh build     – production build
#   bash fe.sh all       – install, icons, build
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
TASK="${1:-all}"

case "$TASK" in
  install) CMD='npm install --no-audit --no-fund' ;;
  icons)   CMD='node check-icons.cjs' ;;
  build)   CMD='npm run build' ;;
  all)     CMD='npm install --no-audit --no-fund && node check-icons.cjs && npm run build' ;;
  *)       CMD="$TASK" ;;
esac

docker run --rm -v "$DIR":/app -w /app node:20-alpine sh -c "$CMD"
