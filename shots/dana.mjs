// Dana's world: what's in her sidebar, and does the tracker answer the phone?
import { chromium } from 'playwright'

const BASE = process.env.BASE || 'http://host.docker.internal:5190'
const out = []
const errors = []
const check = (n, ok, extra = '') => out.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  →  ' + extra}`)

const main = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 170)))
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 170)))

  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.fill('#email', 'dana@meridiancpa.com')
  await page.fill('#password', 'demo1234').catch(() => {})
  await page.click('button.primary.lg, button[type=submit]')
  await page.waitForTimeout(1700)
  await page.mouse.move(0, 0)

  const nav = (await page.locator('aside a').allInnerTexts()).map((t) => t.replace(/\d+$/, '').trim())
  console.log('  sidebar:', nav.join(' · '))
  check('no Returns door', !nav.includes('Returns'))
  check('no Messages door', !nav.includes('Messages'))
  check('no Documents door', !nav.includes('Documents'))
  check('has the client tracker', nav.some((t) => t.includes('Client tracker')))

  await page.goto(`${BASE}/#/tracker`, { waitUntil: 'networkidle' })
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1400)

  const rows = await page.locator('table.data tbody tr').count()
  check('the tracker lists every client', rows > 5, `${rows} rows`)
  check('it says whose move it is',
    (await page.locator('text=/With us|With the client/').count()) > 0)
  check('it says what each is waiting on',
    (await page.locator('table.data tbody tr td:nth-child(4)').first().innerText()).length > 5)

  // It must not leak anything she is not allowed to see.
  const body = await page.locator('.main').innerText()
  check('no money on the tracker', !/\$\s?\d/.test(body), (body.match(/\$\s?[\d,]+/) || [])[0] || '')
  check('no confidence scores', !/\d+%/.test(body), (body.match(/\d+%/) || [])[0] || '')

  // Search by the name a caller would give.
  const first = await page.locator('table.data tbody tr td:first-child').first().innerText()
  const name = first.split('\n')[0].split(' ')[0]
  await page.fill('input[aria-label="Search by client name"]', name)
  await page.waitForTimeout(700)
  const after = await page.locator('table.data tbody tr').count()
  check(`search narrows to "${name}"`, after > 0 && after <= rows, `${after} of ${rows}`)
  await page.screenshot({ path: '/out/D1-tracker.png' })

  await page.goto(`${BASE}/#/dashboard`, { waitUntil: 'networkidle' })
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1200)
  await page.screenshot({ path: '/out/D2-dashboard.png' })

  await browser.close()
  out.forEach((r) => console.log(r))
  console.log(`\nconsole errors: ${errors.length}`)
  errors.slice(0, 8).forEach((e) => console.log('  ' + e))
  process.exit(out.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0)
}

main()
