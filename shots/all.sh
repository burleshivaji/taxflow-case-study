#!/usr/bin/env bash
# Everything, in one go. Run from the project root with the preview server up.
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR/.." || exit 1

export PATH="$HOME/.local/node-v20.18.1/bin:$PATH"

echo "══════════════ build ══════════════"
(cd frontend && npm run build 2>&1 | tail -5)

echo
echo "══════════════ the API, straight from Node ══════════════"
bash "$DIR/runapi.sh" 2>&1 | tail -4

for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:5190 2>/dev/null)
  [ "$code" = "200" ] && break
  sleep 2
done
echo "preview server: $(curl -s -o /dev/null -w '%{http_code}' http://localhost:5190)"

run () {
  echo
  echo "══════════════ $2 ══════════════"
  bash "$DIR/runlocal.sh" "$1" 2>&1 | tail -"${3:-8}"
}

run localwalk.mjs        "all six roles, end to end"        6
run localresponsive.mjs  "no overflow at eight widths"      3
run audit.mjs            "duplicates, dead links, empties" 14
run dana.mjs             "the administrator"               14
run settings.mjs         "firm settings"                    9
run upload.mjs           "sending a document"              10
run clientfig.mjs        "a client cannot reach a figure"  10
run deeplink.mjs         "a pasted link, opened cold"       8

echo
echo "══════════════ done ══════════════"
