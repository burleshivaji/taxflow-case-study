// No horizontal overflow at any width, on every main screen.
import { chromium } from 'playwright'

const BASE = process.env.BASE || 'http://host.docker.internal:5190'
const WIDTHS = [1920, 1440, 1280, 1024, 834, 768, 430, 390]
const results = []
const errors = []

const main = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)))
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))

  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' })
  await page.fill('#email', 'tom@meridiancpa.com')
  await page.fill('#password', 'demo1234').catch(() => {})
  await page.click('button.primary.lg, button[type=submit]')
  await page.waitForTimeout(1600)

  const rid = await page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => /#\/returns\/\d+$/.test(x.href))
    return a ? a.href.split('#')[1] : null
  })

  const routes = ['/dashboard', '/returns', '/documents', '/tasks', '/messages',
    '/ai-queue', '/search?q=W-2', '/permissions']
  if (rid) routes.push(`${rid}/review`, `${rid}/documents`, `${rid}/messages`)

  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 900 })
    for (const route of routes) {
      await page.goto(`${BASE}/#${route}`, { waitUntil: 'networkidle' })
      // Park the pointer: a hover tooltip left open by the previous click
      // widens the page and looks exactly like a layout bug.
      await page.mouse.move(0, 0)
      await page.waitForTimeout(450)
      const o = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth, win: window.innerWidth,
      }))
      const ok = o.doc <= o.win + 1
      results.push(`${ok ? 'PASS' : 'FAIL'}  ${String(w).padStart(4)}px  ${route}${ok ? '' : `  → ${o.doc} vs ${o.win}`}`)
    }
  }

  await browser.close()
  const fails = results.filter((r) => r.startsWith('FAIL'))
  fails.forEach((r) => console.log(r))
  console.log(`\n${results.length - fails.length}/${results.length} clean · console errors: ${errors.length}`)
  errors.slice(0, 8).forEach((e) => console.log('  ' + e))
  process.exit(fails.length || errors.length ? 1 : 0)
}

main()
