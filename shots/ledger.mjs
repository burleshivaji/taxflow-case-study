// Look at the screens the Ledger direction is really about: figures, a source
// document, and the client's side.
import { chromium } from 'playwright'

const BASE = process.env.BASE || 'http://host.docker.internal:5190'

const signIn = async (page, email) => {
  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.fill('#email', email)
  await page.fill('#password', 'demo1234').catch(() => {})
  await page.click('button.primary.lg, button[type=submit]')
  await page.waitForTimeout(1500)
}

const main = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 980 } })).newPage()

  await signIn(page, 'tom@meridiancpa.com')
  const rid = await page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => /#\/returns\/\d+$/.test(x.href))
    return a ? a.href.split('#')[1].replace('/returns/', '') : null
  })

  await page.goto(`${BASE}/#/returns/${rid}/review`, { waitUntil: 'networkidle' })
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1400)
  await page.screenshot({ path: '/out/G1-figures.png' })

  // open a figure's provenance
  const vals = page.locator('.affordance')
  const n = Math.min(await vals.count(), 10)
  for (let i = 0; i < n; i++) {
    await vals.nth(i).click()
    await page.waitForTimeout(450)
    if ((await page.locator('a.btn:has-text("Open full document")').count()) > 0) break
  }
  await page.mouse.move(0, 0)
  await page.waitForTimeout(600)
  await page.screenshot({ path: '/out/G2-trace.png' })

  const open = page.locator('a.btn:has-text("Open full document")').first()
  if ((await open.count()) > 0) {
    await open.click()
    await page.waitForTimeout(1500)
    await page.mouse.move(0, 0)
    await page.screenshot({ path: '/out/G3-document.png' })
  }

  await page.goto(`${BASE}/#/returns`, { waitUntil: 'networkidle' })
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: '/out/G4-returns.png' })

  await signIn(page, 'sam@brightharbor.com')
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: '/out/G5-client.png' })

  await browser.close()
  console.log('captured')
  process.exit(0)
}

main()
