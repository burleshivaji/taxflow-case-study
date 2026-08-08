# Deploying

There is no server, so there is nothing to provision, nothing to pay for and
nothing that can be down. The build is three static files.

```bash
cd frontend
npm install
npm run build
```

`frontend/dist/` is the whole application:

```
index.html          0.6 KB
assets/index.css     39 KB
assets/index.js     1.2 MB   (184 KB over the wire, gzipped)
```

## Anywhere that serves files

**Netlify Drop** — go to [app.netlify.com/drop](https://app.netlify.com/drop)
and drag the `dist` folder onto the page. You get a URL in about thirty
seconds, and no account is needed for the trial link.

**Vercel** — `npx vercel deploy --prod frontend/dist`

**GitHub Pages** — `.github/workflows/pages.yml` does it. Push, then switch
Pages on under *Settings -> Pages -> Source -> GitHub Actions*. The link is
`https://<user>.github.io/<repo>/` and it rebuilds on every push. Works at a
subpath with no changes because `vite.config.js` sets `base: './'`, and deep
links survive because of the routing note below.

Pages is free on public repositories. On a private one it needs a paid plan, so
if the repository has to stay private, use one of the others.

**Anything else** — S3, Cloudflare Pages, a folder on a web server. If it can
serve a file, it can serve this.

## Why hash routing

The app uses `HashRouter`, so a deep link looks like:

```
https://example.com/#/returns/4/documents/88?page=2&highlight=451
```

That is deliberate. With normal paths, a static host asked for
`/returns/4/documents/88` looks for a file at that path, finds nothing and
returns 404 — the link only works if you clicked your way there, which defeats
the point of a shareable link. Everything after `#` never reaches the server, so
deep links survive a cold load on a host with no configuration at all.

The cost is a `#` in the URL. Worth it for a prototype that has to work
wherever it is dropped.

## Local preview of the built output

```bash
cd frontend
npx vite preview --port 5190
```

## One note for whoever hosts it

State lives in memory. Anything a visitor changes — verifying a figure, sending
a message, approving a return — lasts until they reload, then the demo resets
to a known state. That is intentional: every person who opens the link sees the
same practice, in the same condition, without anyone having to reset it.
