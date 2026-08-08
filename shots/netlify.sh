#!/usr/bin/env bash
# Deploy the built site to Netlify. Assumes `netlify login` has already been
# run by the account owner — this script never handles credentials.
[ -d "$HOME/.local/node-v20.18.1/bin" ] && export PATH="$HOME/.local/node-v20.18.1/bin:$PATH"
cd ~/projects/tax/taxflow/frontend || exit 1

echo "node $(node -v)"
echo
echo "=== who is logged in ==="
npx --yes netlify-cli@17 status 2>&1 | tail -20
