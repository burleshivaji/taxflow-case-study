// The client's paperwork now lives inside Messages, and Send a document is in
// the sidebar. Drive the whole loop: pick a file, send it, find it.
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
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 170)))
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 170)))

  // ---------------------------------------------------------- the client ----
  await signIn(page, 'sam@brightharbor.com')

  const nav = (await page.locator('aside a, aside button').allInnerTexts()).map((t) => t.trim())
  console.log('  client sidebar:', nav.filter(Boolean).join(' · '))
  check('Send a document sits in the sidebar', nav.some((t) => /send a document/i.test(t)))

  const rid = await page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => /#\/returns\/\d+$/.test(x.href))
    return a ? a.href.split('/returns/')[1] : null
  })

  // no documents tab on the return any more
  await page.goto(`${BASE}/#/returns/${rid}`, { waitUntil: 'networkidle' })
  await page.mouse.move(0, 0)
  await page.waitForTimeout(1200)
  const tabs = (await page.locator('.tabs a, nav a').allInnerTexts()).map((t) => t.trim())
  console.log('  return tabs:', tabs.filter(Boolean).join(' · '))
  check('no Documents tab on the return', !tabs.some((t) => /^documents/i.test(t)))

  // the old URL sends them where the documents actually live
  await page.goto(`${BASE}/#/returns/${rid}/documents`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1300)
  check('the documents URL redirects into Messages', page.url().includes('filter=documents'), page.url())

  // the Documents filter sits beside All
  const chips = (await page.locator('.filter-chip').allInnerTexts()).map((t) => t.trim())
  console.log('  message filters:', chips.join(' · '))
  check('Documents sits beside All', chips.includes('Documents') && chips.includes('All'))
  check('documents are listed', (await page.locator('.list-row').count()) > 0)

  // client wording only — no firm workflow states
  const pane = await page.locator('.main').innerText()
  check('no firm processing states shown', !/needs checking|hard to read|firm scan|client photo/i.test(pane),
    (pane.match(/needs checking|hard to read|firm scan|client photo/i) || [])[0] || '')
  check('says it in client words', /we’re reading it|we’ve got it/i.test(pane))
  await page.screenshot({ path: '/out/U1-documents.png' })

  // ---------------------------------------------------------- upload it ----
  const before = await page.locator('.list-row').count()
  await page.locator('.nav-action').click()
  await page.waitForTimeout(900)
  check('the upload dialog opens', (await page.locator('.dropzone, input[type=file]').count()) > 0)

  const chooser = page.waitForEvent('filechooser')
  await page.locator('.dropzone').click()
  const fc = await chooser
  await fc.setFiles({ name: 'W-2_Northwind_2025.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x'.repeat(2048)) })
  await page.waitForTimeout(700)
  check('the chosen file is shown back', (await page.locator('text=W-2_Northwind_2025.pdf').count()) > 0)
  await page.screenshot({ path: '/out/U2-dialog.png' })

  await page.locator('button:has-text("Send it")').click()
  await page.waitForTimeout(1600)

  check('it lands in Messages → Documents', page.url().includes('filter=documents'), page.url())
  const after = await page.locator('.list-row').count()
  check('the document appears in the list', after > before, `${before} → ${after}`)
  check('and it is named correctly', (await page.locator('text=W-2_Northwind_2025.pdf').count()) > 0)
  check('shown as still being read', (await page.locator('text=/We’re reading it/').count()) > 0)
  await page.screenshot({ path: '/out/U3-after.png' })

  // ------------------------------------------------------------ the firm ----
  await signIn(page, 'tom@meridiancpa.com')
  const nav2 = (await page.locator('aside a, aside button').allInnerTexts()).map((t) => t.trim())
  check('firm staff keep their Documents list', nav2.some((t) => /^documents/i.test(t)))
  const frid = await page.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find((x) => /#\/returns\/\d+$/.test(x.href))
    return a ? a.href.split('/returns/')[1] : null
  })
  await page.goto(`${BASE}/#/returns/${frid}/documents`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1300)
  check('and reach the return documents tab', page.url().includes('/documents'), page.url())
  check('with their processing states intact',
    /needs checking|checked|reference/i.test(await page.locator('.main').innerText()))

  await browser.close()
  out.forEach((r) => console.log(r))
  console.log(`\nconsole errors: ${errors.length}`)
  errors.slice(0, 8).forEach((e) => console.log('  ' + e))
  process.exit(out.some((r) => r.startsWith('FAIL')) || errors.length ? 1 : 0)
}

main()
