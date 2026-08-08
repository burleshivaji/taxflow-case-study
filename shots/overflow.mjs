// Which element actually widens the page? An element sticking out inside an
// overflow:auto box is fine — it scrolls there. Only unclipped ones count.
import { chromium } from 'playwright'

const BASE = process.env.BASE || 'http://host.docker.internal:5190'

const main = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()

  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' })
  await page.fill('#email', 'tom@meridiancpa.com')
  await page.fill('#password', 'demo1234').catch(() => {})
  await page.click('button.primary.lg, button[type=submit]')
  await page.waitForTimeout(1600)

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`${BASE}/#/permissions`, { waitUntil: 'networkidle' })
  // Park the pointer. A tooltip open under a stray cursor is a measurement
  // artefact, not a layout bug — a real page doesn't load pre-hovered.
  await page.mouse.move(0, 0)
  await page.waitForTimeout(900)

  const out = await page.evaluate(() => {
    const W = window.innerWidth
    const clipped = (el) => {
      let p = el.parentElement
      while (p) {
        const ox = getComputedStyle(p).overflowX
        if (ox === 'auto' || ox === 'hidden' || ox === 'scroll' || ox === 'clip') return true
        p = p.parentElement
      }
      return false
    }
    const bad = []
    document.querySelectorAll('*').forEach((el) => {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return
      if (r.right <= W + 1) return
      if (clipped(el)) return
      bad.push({
        tag: el.tagName.toLowerCase(),
        cls: String(el.className || '').slice(0, 50),
        right: Math.round(r.right),
        width: Math.round(r.width),
        text: (el.textContent || '').trim().slice(0, 50),
      })
    })
    // Every element whose own content is wider than its box. The shallowest
    // one that isn't a deliberate scroll container is the real fault.
    const wide = []
    document.querySelectorAll('*').forEach((el) => {
      if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
        let depth = 0
        for (let p = el; p; p = p.parentElement) depth++
        wide.push({
          depth,
          tag: el.tagName.toLowerCase(),
          cls: String(el.className || '').slice(0, 44),
          scrollW: el.scrollWidth,
          clientW: el.clientWidth,
          overflowX: getComputedStyle(el).overflowX,
        })
      }
    })

    // Pin down the one container that keeps overflowing.
    const probe = []
    document.querySelectorAll('.grid.grid-2 > div').forEach((col, i) => {
      const cs = getComputedStyle(col)
      probe.push({ what: `col${i}`, w: col.clientWidth, sw: col.scrollWidth, display: cs.display })
      ;[...col.children].forEach((ch, j) => {
        const c2 = getComputedStyle(ch)
        probe.push({
          what: `  col${i}.child${j} .${String(ch.className).slice(0, 30)}`,
          w: ch.clientWidth, sw: ch.scrollWidth,
          display: c2.display, flexWrap: c2.flexWrap,
          widest: Math.max(0, ...[...ch.children].map((g) => g.getBoundingClientRect().width)),
          kids: ch.children.length,
        })
      })
    })

    return {
      probe,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: W,
      bodyScroll: document.body.scrollWidth,
      unclipped: bad.sort((a, b) => b.right - a.right).slice(0, 10),
      wide: wide.sort((a, b) => a.depth - b.depth).slice(0, 12),
    }
  })

  console.log(`scrollWidth=${out.scrollWidth} innerWidth=${out.innerWidth} bodyScroll=${out.bodyScroll}`)
  console.log('--- unclipped elements past the edge ---')
  out.unclipped.forEach((c) =>
    console.log(`  right=${c.right} w=${c.width}  ${c.tag}.${c.cls}  "${c.text}"`))
  if (!out.unclipped.length) console.log('  (none — the overflow is inside a scroll container)')
  console.log('--- the grid-2 block ---')
  out.probe.forEach((p) => console.log(`  ${p.what}: w=${p.w} scrollW=${p.sw} display=${p.display}${p.flexWrap ? ` wrap=${p.flexWrap}` : ''}${p.widest ? ` widestChild=${Math.round(p.widest)} kids=${p.kids}` : ''}`))
  console.log('--- elements wider than their own box (shallowest first) ---')
  out.wide.forEach((c) =>
    console.log(`  depth=${c.depth} ${c.tag}.${c.cls}  scrollW=${c.scrollW} clientW=${c.clientW} overflowX=${c.overflowX}`))

  await browser.close()
  process.exit(0)
}

main()
