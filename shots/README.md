# Verification

Two kinds of check live here.

## Without a browser

`apicheck.mjs` drives the in-browser store straight from Node. It bundles
`src/api/local` with esbuild and calls `handle()` the same way `client.js` does,
so it covers capabilities, every route, and the shapes the screens read. No
Docker, no server, about two seconds.

    ./runapi.sh

## With a browser

The rest drive a real browser through the built site. Start it first:

    cd frontend && npm run build && npx vite preview --port 5190

Then, from this directory:

    ./runlocal.sh localwalk.mjs        # all six roles, end to end
    ./runlocal.sh localresponsive.mjs  # horizontal overflow at eight widths
    ./runlocal.sh audit.mjs            # duplicates, dead links, empty sections
    ./runlocal.sh upload.mjs           # sending a document, end to end
    ./runlocal.sh dana.mjs             # the administrator
    ./runlocal.sh settings.mjs         # firm settings
    ./runlocal.sh clientfig.mjs        # a client cannot reach the figures
    ./runlocal.sh deeplink.mjs         # a pasted link, opened cold
    ./runlocal.sh ledger.mjs           # screenshots of the main screens

Each runs Playwright in Docker, so nothing needs installing locally.
`overflow.mjs` is a diagnostic: it reports which element is actually widening
the page, rather than leaving you to guess.

## The Python

One-off data fixes, kept as a record of what was changed and why. They have all
been applied to `seed.json` already.

    dedupe.py      the generator gave one return the same task title three times
    proposals.py   settled corrections left pending by a flow that was removed
    clientcaps.py  dropped client capabilities with no screen behind them
    deadcaps.py    the same, for the one seasonal staff still carried
    msgcap.py      gave clients a capability to answer their own conversation

`checkdoc.py` is the one you can re-run. It reads the quick-reference tables in
`docs/PERMISSIONS.md` and checks every cell against the capabilities in the
seed, so the document cannot quietly drift from the code.

    python3 checkdoc.py

`align.py` is not a fix, it is a formatter. It lines the markdown tables up in
the source so the docs are readable before they are rendered, counting the tick
and cross as the two columns a terminal actually gives them.

    python3 align.py ../docs/PERMISSIONS.md

Screenshots land in `out/`, which the container writes as root. `tidy.sh`
removes them along with `node_modules`.
