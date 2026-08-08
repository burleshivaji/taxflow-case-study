#!/usr/bin/env bash
# Build fresh and put a copy on the Desktop, ready to drag into a browser.
[ -d "$HOME/.local/node-v20.18.1/bin" ] && export PATH="$HOME/.local/node-v20.18.1/bin:$PATH"
cd ~/projects/tax/taxflow/frontend || exit 1

# OneDrive redirects the Desktop on this machine, so prefer that if it exists.
for d in "/mnt/c/Users/boorl/OneDrive/Desktop" "/mnt/c/Users/boorl/Desktop"; do
  [ -d "$d" ] && DESK="$d" && break
done
[ -z "$DESK" ] && { echo "no Desktop found"; exit 1; }

OUT="$DESK/taxflow-dist"

npm run build 2>&1 | tail -4

rm -rf "$OUT"
mkdir -p "$OUT"
cp -r dist/. "$OUT"/

echo
echo "Desktop is: $DESK"
echo "folder is:  $OUT"
find "$OUT" -type f -printf '  %P  (%s bytes)\n'
