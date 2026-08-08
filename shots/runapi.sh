#!/usr/bin/env bash
# Bundle the in-browser store and drive it from Node.
export PATH="$HOME/.local/node-v20.18.1/bin:$PATH"
ROOT=~/projects/tax/taxflow
cd "$ROOT" || exit 1

cat > "$ROOT/shots/_entry.js" <<JS
export { handle } from '$ROOT/frontend/src/api/local/index.js'
JS

npx --yes esbuild "$ROOT/shots/_entry.js" \
  --bundle --platform=node --format=cjs \
  --loader:.json=json \
  --outfile="$ROOT/shots/_bundle.cjs" \
  --log-level=error || exit 1

node "$ROOT/shots/apicheck.mjs"
code=$?
rm -f "$ROOT/shots/_bundle.cjs" "$ROOT/shots/_entry.js"
exit $code
