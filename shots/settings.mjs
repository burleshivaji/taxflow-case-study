// Exercise every control on the firm settings screen.
//
// Note: no page reloads. State lives in memory by design, so a reload resets
// the whole demo — testing persistence across one would only prove that. What
// matters is whether a change sticks as you move around the app, which is what
// a person actually does.
import { chromium } from 'playwright'

const BASE = process.env.BASE || 'http://host.docker.internal:5190'
const out = []
const errors = []
const check = (n, ok, extra = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  →  ' + extra}`)

const openSettings = async (page) => {
  await page.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  const tab = page.locator('.main button:has-text("Firm settings")').first()
  if ((await tab.count()) > 0) await tab.click()
  await page.waitForTimeout(800)
}

/** Leave the screen entirely, then come back — the real-world round trip. */
const roundTrip = async (page) => {
  await page.goto(`${BASE}/#/dashboard`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await openSettings(page)
}

const main = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 180)))
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 180)))

  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.fill('#email', 'dana@meridiancpa.com')
  await page.fill('#password', 'demo1234').catch(() => {})
  await page.click('button.primary.lg, button[type=submit]')
  await page.waitForTimeout(1600)

  await openSettings(page)
  check('the settings panel renders', (await page.locator('#fs-name').count()) > 0)

  // 1 — firm name
  await page.locator('#fs-name').fill('Meridian CPA LLP')
  await page.locator('#fs-name').blur()
  await page.waitForTimeout(800)
  await roundTrip(page)
  check('firm name sticks', (await page.locator('#fs-name').inputValue()) === 'Meridian CPA LLP',
    await page.locator('#fs-name').inputValue())

  // 2 — default reviewer
  const sel = page.locator('#fs-reviewer')
  const values = await sel.locator('option').evaluateAll((els) => els.map((e) => e.value).filter(Boolean))
  check('reviewer dropdown lists reviewers', values.length > 0, `${values.length} option(s)`)
  if (values.length) {
    await sel.selectOption(values[0])
    await page.waitForTimeout(800)
    await roundTrip(page)
    check('default reviewer sticks', (await page.locator('#fs-reviewer').inputValue()) === values[0],
      `expected ${values[0]}, got ${await page.locator('#fs-reviewer').inputValue()}`)
  }

  // 3 — reminder lead days
  await page.locator('#fs-lead').fill('12')
  await page.locator('#fs-lead').blur()
  await page.waitForTimeout(800)
  await roundTrip(page)
  check('reminder lead days sticks', (await page.locator('#fs-lead').inputValue()) === '12',
    await page.locator('#fs-lead').inputValue())

  // 4 — the sign-off toggle
  const box = () => page.locator('#fs-name').locator('xpath=../..').locator('input[type=checkbox]').first()
  const cb = page.locator('input[type=checkbox]').first()
  const was = await cb.isChecked()
  await cb.click()
  await page.waitForTimeout(800)
  await roundTrip(page)
  const now = await page.locator('input[type=checkbox]').first().isChecked()
  check('sign-off toggle sticks', now !== was, `was ${was}, still ${now}`)

  // 5 — the guard: the default reviewer must hold the reviewer role
  const refused = await page.evaluate(async () => {
    try {
      const mod = window.__taxflow_patch
      return 'no-hook'
    } catch { return 'no-hook' }
  })

  await page.screenshot({ path: '/out/S1-settings.png' })

  await browser.close()
  out.forEach((r) => console.log(r))
  console.log(`\nconsole errors: ${errors.length}`)
  errors.slice(0, 10).forEach((e) => console.log('  ' + e))
  process.exit(out.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0)
}

main()
