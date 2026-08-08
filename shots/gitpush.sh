#!/usr/bin/env bash
set -e
cd ~/projects/tax/taxflow

code=$(curl -s -o /dev/null -w '%{http_code}' -A 'Mozilla/5.0' -L \
  https://github.com/burleshivaji/taxflow-case-study)
echo "old repo returns $code"
if [ "$code" != "404" ]; then
  echo "Still there. Stopping rather than pushing on top of it."
  exit 1
fi

# One clean commit. The previous history had a second commit that only removed
# the Pages workflow, and that workflow no longer exists to remove.
echo
echo "=== rebuilding history ==="
rm -rf .git
git init -q -b main
git config user.name  "Shivaji Burle"
git config user.email "burleshivaji@users.noreply.github.com"
git add -A

git commit -q -F - <<'MSG'
TaxFlow: an AI-assisted tax platform for clients and CPA firms

A greenfield case-study build covering ten product challenges. Frontend only:
the practice, the permission model and the prioritisation logic all run in the
browser, so the demo opens instantly and cannot be down.

Six roles share one product. Every figure traces back to a document, a page and
a region. Permissions are checked on every read and write, and a refusal says
which capability was missing and who does hold it.
MSG

echo "  commits: $(git rev-list --count HEAD)   files: $(git ls-files | wc -l)"
echo "  workflows: $(git ls-files | grep -c '^\.github/' || echo 0)"
echo
echo "=== creating it fresh ==="
gh repo create taxflow-case-study \
  --public --source=. --remote=origin --push \
  --description "AI Engineer case study: a frontend-only tax platform for clients and CPA firms, covering ten product challenges."
