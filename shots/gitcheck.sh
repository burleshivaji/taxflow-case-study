#!/usr/bin/env bash
cd ~/projects/tax/taxflow || exit 1
sleep 5
echo "=== workflow runs ==="
gh run list --limit 5 2>&1 | head -6
echo
echo "=== is the workflow file gone from GitHub? ==="
curl -s -o /dev/null -w '  %{http_code}  .github/workflows/pages.yml  (404 is what we want)\n' \
  https://raw.githubusercontent.com/burleshivaji/taxflow-case-study/main/.github/workflows/pages.yml
echo
echo "=== repo still fine ==="
curl -s -o /dev/null -w '  %{http_code}  repo page\n' -L -A 'Mozilla/5.0' \
  https://github.com/burleshivaji/taxflow-case-study
curl -s -o /dev/null -w '  %{http_code}  README\n' \
  https://raw.githubusercontent.com/burleshivaji/taxflow-case-study/main/README.md
