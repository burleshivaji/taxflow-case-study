// Drive the ported build with no server behind it. Same product, same screens
// — the question is whether the browser-side store answers everything the UI
// asks for, for every role.
import { chromium } from 'playwright'

const BASE = process.env.BASE || 'http://host.docker.internal:5190'
const results = []
const errors = []
let screen = 'boot'
const check = (n, ok, extra = '') => {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  →  ' + extra}`)
  return ok
}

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

const visit = async (page, route, label) => {
  screen = label
  await page.goto(`${BASE}/#${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(900)
  const broke = await page.locator('text=/Something went wrong|Failed to load|No route for/i').count()
  check(`${label} loads`, broke === 0)
}

const run = async (page) => {
  // ------------------------------------------------------------ preparer ----
  await signIn(page, 'tom@meridiancpa.com')
  check('preparer signs in', page.url().includes('/dashboard'), page.url())
  check('the focus card renders', (await page.locator('.focus-card, .focus').count()) > 0)
  check('and shows why', (await page.locator('text=/Why this one/i').count()) > 0)
  await page.screenshot({ path: '/out/L01-dashboard.png' })

  await visit(page, '/returns', 'returns list')
  const rows = await page.locator('table tbody tr').count()
  check('returns list has rows', rows > 0, `${rows}`)
  await page.locator('table tbody tr').first().click()
  await page.waitForTimeout(1400)
  const m = page.url().match(/\/returns\/(\d+)/)
  const rid = m ? m[1] : null
  check('opens a return', Boolean(rid), page.url())
  if (!rid) return
  await page.screenshot({ path: '/out/L02-return.png' })

  for (const [path, label] of [['review', 'review'], ['documents', 'documents'],
    ['tasks', 'tasks'], ['messages', 'messages'], ['questionnaire', 'questionnaire'], ['ai', 'ai']]) {
    await visit(page, `/returns/${rid}/${path}`, `${label} tab`)
  }
  await page.screenshot({ path: '/out/L03-review.png' })

  // traceability
  screen = 'trace'
  await page.goto(`${BASE}/#/returns/${rid}/review`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const vals = page.locator('.affordance')
  const n = Math.min(await vals.count(), 10)
  check('figures render', n > 0)
  let opened = false
  for (let i = 0; i < n; i++) {
    await vals.nth(i).click()
    await page.waitForTimeout(500)
    if ((await page.locator('a.btn:has-text("Open full document")').count()) > 0) { opened = true; break }
  }
  check('provenance offers the source document', opened)
  if (opened) {
    await page.locator('a.btn:has-text("Open full document")').first().click()
    await page.waitForTimeout(1400)
    check('the document opens', /documents\/\d+/.test(page.url()), page.url())
    check('with a highlight', (await page.locator('[class*=highlight], .hl').count()) > 0)
    await page.screenshot({ path: '/out/L04-document.png' })
  }

  // a write, and it must stick
  screen = 'verify'
  await page.goto(`${BASE}/#/returns/${rid}/review`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const verifyBtn = page.locator('button:has-text("Verify")').first()
  if ((await verifyBtn.count()) > 0) {
    await verifyBtn.click()
    await page.waitForTimeout(1200)
    check('verifying a figure works', (await page.locator('text=/Verified|verified/').count()) > 0)
  } else {
    check('a verify control is offered', false, 'none found')
  }

  await visit(page, '/ai-queue', 'AI queue')
  await visit(page, '/documents', 'all documents')
  await visit(page, '/tasks', 'all tasks')
  await visit(page, '/messages', 'all messages')
  await visit(page, '/search?q=W-2', 'search')
  await visit(page, '/permissions', 'permissions')
  await page.screenshot({ path: '/out/L05-permissions.png' })

  // ------------------------------------------------------------- others ----
  for (const [email, label, expect] of [
    ['marcus@meridiancpa.com', 'reviewer', '/dashboard'],
    ['jess@meridiancpa.com', 'seasonal', '/dashboard'],
    ['dana@meridiancpa.com', 'administrator', '/dashboard'],
    ['sam@brightharbor.com', 'business owner', '/home'],
    ['elena@example.com', 'new client', null],
  ]) {
    screen = label
    await signIn(page, email)
    const url = page.url()
    check(`${label} signs in`, !url.endsWith('/#/') || url.includes('onboarding'), url)
    if (expect) check(`${label} lands on ${expect}`, url.includes(expect) || url.includes('onboarding'), url)
    await page.screenshot({ path: `/out/L06-${label.replace(/\s+/g, '-')}.png` })
  }

  // the administrator must still be refused a document's contents
  screen = 'dana-document'
  await signIn(page, 'dana@meridiancpa.com')
  await page.goto(`${BASE}/#/documents`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1400)
  if ((await page.locator('table tbody tr').count()) > 0) {
    await page.locator('table tbody tr').first().click()
    await page.waitForTimeout(1400)
    check('the administrator cannot read a document',
      (await page.locator('text=/no operational reason|not have permission|locked/i').count()) > 0)
    await page.screenshot({ path: '/out/L07-dana-locked.png' })
  }
  await visit(page, '/admin', 'admin console')
}

const main = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  page.on('console', (m) => m.type() === 'error' && errors.push(`[${screen}] ${m.text().slice(0, 200)}`))
  page.on('pageerror', (e) => errors.push(`[${screen}] ${String(e).slice(0, 200)}`))
  try {
    await run(page)
  } catch (e) {
    check(`the walkthrough finished (died at "${screen}")`, false, String(e).slice(0, 240))
  } finally {
    await browser.close().catch(() => {})
  }
  results.forEach((r) => console.log(r))
  console.log(`\nCONSOLE ERRORS: ${errors.length}`)
  errors.slice(0, 25).forEach((e) => console.log('  ' + e))
  process.exit(results.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0)
}

main()
