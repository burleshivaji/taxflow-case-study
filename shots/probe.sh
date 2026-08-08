#!/usr/bin/env bash
# Check the live site the way a stranger would: no cache, no login, and check
# the assets the page asks for rather than trusting that the page loaded.
BASE="${1:-https://taxflow-shivaji-ggcpa.netlify.app}"
echo "checking $BASE"
echo

code=$(curl -s -o /tmp/idx.html -w '%{http_code}' "$BASE/")
echo "  $code  /  ($(wc -c < /tmp/idx.html) bytes)"

for p in $(grep -oE '\./assets/[^"]+' /tmp/idx.html | sed 's|^\.||'); do
  c=$(curl -s -o /dev/null -w '%{http_code}' "$BASE$p")
  echo "  $c  $p"
done

echo
echo "a deep link, opened cold:"
c=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/#/returns/4/documents/88?page=2")
echo "  $c  /#/returns/4/documents/88?page=2"

echo
echo "the old backslash bug:"
c=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/assets%5Cindex-hnYv2fEg.js")
echo "  $c  (404 is correct)"
