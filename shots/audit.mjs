// Open every role's dashboard, look for things said twice, counts that
// disagree, links that go nowhere, and controls that do nothing.
import { chromium } from 'playwright'

const BASE = process.env.BASE || 'http://host.docker.internal:5190'

const ROLES = [
  ['tom@meridiancpa.com', 'preparer'],
  ['marcus@meridiancpa.com', 'reviewer'],
  ['jess@meridiancpa.com', 'seasonal'],
  ['dana@meridiancpa.com', 'administrator'],
  ['sam@brightharbor.com', 'business-owner'],
  ['elena@example.com', 'new-client'],
]

const findings = []
const note = (role, kind, msg) => findings.push(`${kind}  [${role}] ${msg}`)

const signIn = async (page, email) => {
  await page.goto(`${BASE}/#/`, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.fill('#email', email)
  await page.fill('#password', 'demo1234').catch(() => {})
  await page.click('button.primary.lg, button[type=submit]')
  await page.waitForTimeout(1700)
  await page.mouse.move(0, 0)
}

const main = async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 140)))
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 140)))

  for (const [email, role] of ROLES) {
    await signIn(page, email)
    await page.waitForTimeout(900)

    const report = await page.evaluate(() => {
      const txt = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim()

      // --- headings said more than once ---------------------------------
      const heads = [...document.querySelectorAll('h1,h2,h3,h4')].map(txt).filter(Boolean)
      const headDupes = heads.filter((h, i) => heads.indexOf(h) !== i)

      // --- the same client listed more than once on one screen ----------
      const rowLinks = [...document.querySelectorAll('a[href*="/returns/"]')]
      const byHref = {}
      rowLinks.forEach((a) => {
        const m = a.getAttribute('href').match(/\/returns\/(\d+)/)
        if (!m) return
        const label = txt(a).slice(0, 60)
        if (!label) return
        byHref[m[1]] = byHref[m[1]] || []
        byHref[m[1]].push(label)
      })
      const repeatedReturns = Object.entries(byHref)
        .filter(([, labels]) => labels.length > 1)
        .map(([id, labels]) => `return ${id} appears ${labels.length}× — ${[...new Set(labels)].join(' | ')}`)

      // --- stat cards: same label twice, or same number claimed twice ----
      const stats = [...document.querySelectorAll('.stat, .stat-card')].map((el) => ({
        label: txt(el.querySelector('.stat-label')) || '',
        value: txt(el.querySelector('.stat-value')) || '',
      })).filter((s) => s.label)
      const statLabels = stats.map((s) => s.label)
      const statDupes = statLabels.filter((l, i) => statLabels.indexOf(l) !== i)

      // --- identical list rows repeated ---------------------------------
      const rows = [...document.querySelectorAll('.list-row')].map(txt).filter((t) => t.length > 12)
      const rowDupes = [...new Set(rows.filter((r, i) => rows.indexOf(r) !== i))]

      // --- controls that lead nowhere -----------------------------------
      const deadLinks = [...document.querySelectorAll('a')]
        .filter((a) => {
          const h = a.getAttribute('href')
          return !h || h === '#' || h === '#/' || h.endsWith('undefined') || h.includes('/null')
        })
        .map((a) => txt(a).slice(0, 40))
        .filter(Boolean)

      const deadButtons = [...document.querySelectorAll('button')]
        .filter((b) => !b.disabled && !b.onclick && !b.getAttribute('aria-label') && !txt(b))
        .map((b) => b.className)

      // --- empty sections -----------------------------------------------
      const emptyCards = [...document.querySelectorAll('.card')]
        .filter((c) => txt(c).length < 8)
        .map((c) => c.className)

      return {
        url: location.hash,
        headDupes: [...new Set(headDupes)],
        repeatedReturns,
        statDupes: [...new Set(statDupes)],
        stats,
        rowDupes,
        deadLinks: [...new Set(deadLinks)],
        deadButtons,
        emptyCards,
        headings: heads,
      }
    })

    report.headDupes.forEach((h) => note(role, 'DUPE ', `heading twice: "${h}"`))
    report.repeatedReturns.forEach((r) => note(role, 'DUPE ', r))
    report.statDupes.forEach((s) => note(role, 'DUPE ', `stat card label twice: "${s}"`))
    report.rowDupes.forEach((r) => note(role, 'DUPE ', `identical row twice: "${r.slice(0, 70)}"`))
    report.deadLinks.forEach((l) => note(role, 'DEAD ', `link goes nowhere: "${l}"`))
    report.emptyCards.forEach((c) => note(role, 'EMPTY', `card renders nothing: .${c}`))

    console.log(`\n===== ${role} =====  ${report.url}`)
    console.log(`  sections: ${report.headings.join(' · ')}`)
    console.log(`  stat cards: ${report.stats.map((s) => `${s.value} ${s.label}`).join('  |  ') || '(none)'}`)

    await page.screenshot({ path: `/out/A-${role}.png` })
  }

  console.log('\n================ findings ================')
  if (!findings.length) console.log('  nothing duplicated, nothing dead')
  findings.forEach((f) => console.log('  ' + f))
  console.log(`\nconsole errors: ${errors.length}`)
  errors.slice(0, 10).forEach((e) => console.log('  ' + e))

  await browser.close()
  process.exit(0)
}

main()
