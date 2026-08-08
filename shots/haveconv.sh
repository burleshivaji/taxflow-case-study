#!/usr/bin/env bash
for t in git gh; do
  if command -v "$t" >/dev/null 2>&1; then
    echo "$t: $($t --version 2>&1 | head -1)"
  else
    echo "$t: MISSING"
  fi
done
echo
echo "git identity:"
git config --global user.name  2>/dev/null || echo "  no user.name set"
git config --global user.email 2>/dev/null || echo "  no user.email set"
echo
echo "gh auth:"
gh auth status 2>&1 | head -5
