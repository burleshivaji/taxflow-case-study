#!/usr/bin/env bash
# Render the README as a single self-contained HTML file. Open it in a browser
# and Print -> Save as PDF if the submission form wants a PDF.
cd ~/projects/tax/taxflow || exit 1
OUT=/mnt/c/Users/boorl/Downloads/TaxFlow-README.html

python3 - "$OUT" <<'PY'
import sys
from markdown_it import MarkdownIt

body = MarkdownIt("commonmark").enable("table").render(
    open("README.md", encoding="utf-8").read()
)

html = """<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>TaxFlow — what is real and what is simulated</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font: 11pt/1.55 -apple-system, "Segoe UI", Roboto, sans-serif;
         color: #1a1a1a; max-width: 46em; margin: 3em auto; padding: 0 1.5em; }
  h1 { font-size: 1.9em; margin: 0 0 .2em; }
  h2 { font-size: 1.25em; margin: 1.8em 0 .4em;
       border-bottom: 1px solid #e2e0da; padding-bottom: .2em; }
  h3 { font-size: 1.05em; margin: 1.3em 0 .3em; }
  code { font: .88em/1.4 ui-monospace, "Cascadia Code", Consolas, monospace;
         background: #f4f2ec; padding: .1em .35em; border-radius: 3px; }
  pre { background: #f4f2ec; padding: .8em 1em; border-radius: 4px;
        overflow-x: auto; }
  pre code { background: none; padding: 0; }
  table { border-collapse: collapse; width: 100%; margin: 1em 0; font-size: .92em; }
  th, td { border: 1px solid #e2e0da; padding: .4em .6em;
           text-align: left; vertical-align: top; }
  th { background: #f4f2ec; }
  a { color: #7a2e2e; }
  blockquote { border-left: 3px solid #d8d4c8; margin: 1em 0;
               padding: .2em 1em; color: #555; }
  @media print { body { margin: 0; max-width: none; } a { color: #000; } }
</style></head><body>
""" + body + "\n</body></html>\n"

open(sys.argv[1], "w", encoding="utf-8").write(html)
print(f"{len(html)} bytes")
PY

ls -la "$OUT"
