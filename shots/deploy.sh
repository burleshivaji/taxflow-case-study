#!/usr/bin/env bash
# Build fresh and publish. Requires `login.sh` to have been run once.
[ -d "$HOME/.local/node-v20.18.1/bin" ] && export PATH="$HOME/.local/node-v20.18.1/bin:$PATH"
cd ~/projects/tax/taxflow/frontend || exit 1

NAME="${1:-}"

npx --yes netlify-cli@17 status >/dev/null 2>&1 || {
  echo "Not logged in. Run shots/login.sh first."
  exit 1
}

echo "=== build ==="
npm run build 2>&1 | tail -5

echo
echo "=== deploy ==="
if [ -n "$NAME" ]; then
  npx --yes netlify-cli@17 deploy --prod --dir=dist --site="$NAME" 2>&1 | tail -20
else
  npx --yes netlify-cli@17 deploy --prod --dir=dist 2>&1 | tail -20
fi
