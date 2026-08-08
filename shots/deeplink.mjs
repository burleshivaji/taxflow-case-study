// The claim: paste the URL and it comes back to the exact page, with the
// region still highlighted. Test it cold — fresh tab, no click history.
import { chromium } from 'playwright'

const BASE = process.env.BASE || 'http://host.docker.internal:5190'
const out = []
const check = (n, ok, extra = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  →  ' + extra}`)

const signIn = async (page) => {
  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.fill('#email', 'tom@meridiancpa.com')
  await page.fill('#password', 'demo1234').catch(() => {})
  await page.click('button.primary.lg, button[type=submit]')
  await page.waitForTimeout(1600)
}

const main = async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)))

  // --- walk in the normal way and capture the URL we land on -------------
  await signIn(page)
  const rid = await page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => /#\/returns\/\d+$/.test(x.href))
    return a ? a.href.split('/returns/')[1] : null
  })
  await page.goto(`${BASE}/#/returns/${rid}/review`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1300)

  const vals = page.locator('.affordance')
  const n = Math.min(await vals.count(), 12)
  for (let i = 0; i < n; i++) {
    await vals.nth(i).click()
    await page.waitForTimeout(450)
    if ((await page.locator('a.btn:has-text("Open full document")').count()) > 0) break
  }
  await page.locator('a.btn:has-text("Open full document")').first().click()
  await page.waitForTimeout(1500)

  const deepUrl = page.url()
  console.log('  the URL you would copy:')
  console.log('   ', deepUrl)
  check('the URL carries page, highlight and field',
    /page=\d+/.test(deepUrl) && /highlight=\d+/.test(deepUrl) && /field=\d+/.test(deepUrl), deepUrl)

  const wasHighlighted = await page.locator('[class*=highlight], .hl, mark').count()
  check('a region is highlighted after clicking through', wasHighlighted > 0, String(wasHighlighted))

  // --- now the real test: a completely fresh tab -------------------------
  const fresh = await ctx.newPage()
  fresh.on('pageerror', (e) => errors.push(`[cold] ${String(e).slice(0, 140)}`))
  await fresh.goto(deepUrl, { waitUntil: 'networkidle' })
  await fresh.mouse.move(0, 0)
  await fresh.waitForTimeout(1800)

  check('a cold load lands on the document, not the home screen',
    /documents\/\d+/.test(fresh.url()), fresh.url())
  const coldHighlight = await fresh.locator('[class*=highlight], .hl, mark').count()
  check('and the region is still highlighted', coldHighlight > 0, String(coldHighlight))
  check('and it still knows which return line sent you',
    (await fresh.locator('a:has-text("Back to the return line")').count()) > 0)

  const body = await fresh.locator('.main').innerText()
  check('the document actually rendered', body.length > 200, `${body.length} chars`)
  await fresh.screenshot({ path: '/out/DL-cold.png' })

  await browser.close()
  out.forEach((r) => console.log(r))
  console.log(`\npage errors: ${errors.length}`)
  errors.slice(0, 5).forEach((e) => console.log('  ' + e))
  process.exit(out.some((r) => r.startsWith('FAIL')) ? 1 : 0)
}

main()
