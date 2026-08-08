// The figures screen is firm work now. Check the client can't reach it, and
// that firm staff still can.
import { chromium } from 'playwright'

const BASE = process.env.BASE || 'http://host.docker.internal:5190'
const out = []
const errors = []
const check = (n, ok, extra = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  →  ' + extra}`)

const signIn = async (page, email) => {
  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.fill('#email', email)
  await page.fill('#password', 'demo1234').catch(() => {})
  await page.click('button.primary.lg, button[type=submit]')
  await page.waitForTimeout(1600)
  await page.mouse.move(0, 0)
}

const main = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 160)))
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)))

  // ---- the client -------------------------------------------------------
  await signIn(page, 'sam@brightharbor.com')
  const rid = await page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => /#\/returns\/\d+$/.test(x.href))
    return a ? a.href.split('/returns/')[1] : null
  })
  check('found the client’s return', Boolean(rid), String(rid))

  await page.goto(`${BASE}/#/returns/${rid}`, { waitUntil: 'networkidle' })
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1200)

  const tabs = (await page.locator('.tabs a, nav a').allInnerTexts()).map((t) => t.trim())
  console.log('  client tabs:', tabs.filter(Boolean).join(' · '))
  check('no figures tab for the client', !tabs.some((t) => /figures|review/i.test(t)))

  // typing the URL must not land them on a screen with no door
  await page.goto(`${BASE}/#/returns/${rid}/review`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1300)
  check('the review URL redirects a client away', !page.url().includes('/review'), page.url())
  check('and lands somewhere real', (await page.locator('.card').count()) > 0)
  await page.screenshot({ path: '/out/C1-client.png' })

  // the client still has what they need
  check('documents still available', tabs.some((t) => /documents/i.test(t)))
  check('messages still available', tabs.some((t) => /messages/i.test(t)))

  // ---- firm staff -------------------------------------------------------
  await signIn(page, 'tom@meridiancpa.com')
  const frid = await page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => /#\/returns\/\d+$/.test(x.href))
    return a ? a.href.split('/returns/')[1] : null
  })
  await page.goto(`${BASE}/#/returns/${frid}/review`, { waitUntil: 'networkidle' })
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1300)
  check('firm staff still reach the review workspace', page.url().includes('/review'), page.url())
  check('and the figures render', (await page.locator('.affordance').count()) > 0)

  // ---- the permissions page must not advertise what's gone --------------
  await signIn(page, 'sam@brightharbor.com')
  await page.goto(`${BASE}/#/permissions`, { waitUntil: 'networkidle' })
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1300)
  // The "You can" chips are the client's own granted capabilities. The matrix
  // below legitimately lists every capability for every role, so checking the
  // whole page would flag a row that is meant to be there.
  const granted = (await page.locator('.chip.ok').allInnerTexts()).map((t) => t.trim().toLowerCase())
  console.log('  client is told they can:', granted.join(' · '))
  check('confirm value is no longer offered', !granted.includes('confirm value'))
  check('dispute value is no longer offered', !granted.includes('dispute value'))
  check('propose correction is no longer offered', !granted.includes('propose correction'))
  check('but they can still upload and message', granted.some((g) => g.includes('upload')))
  await page.screenshot({ path: '/out/C2-permissions.png' })

  await browser.close()
  out.forEach((r) => console.log(r))
  console.log(`\nconsole errors: ${errors.length}`)
  errors.slice(0, 8).forEach((e) => console.log('  ' + e))
  process.exit(out.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0)
}

main()
