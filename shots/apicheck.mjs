/**
 * Drives the in-browser API straight from Node, with no browser involved.
 *
 * The store is plain modules, so esbuild can bundle it and Node can call
 * `handle()` exactly the way `client.js` does. That covers the part of this
 * cleanup that could actually break something: capabilities, the routes that
 * were removed, and the shapes every screen reads.
 */
import { handle } from './_bundle.cjs'

const out = []
const check = (name, ok, extra = '') =>
  out.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ->  ' + extra}`)

const call = async (method, path, body) => handle(path, { method, body })

const signIn = async (email) => {
  const r = await call('POST', '/auth/login', { email, password: 'demo1234' })
  return r
}

const gone = async (name, method, path, body) => {
  try {
    await call(method, path, body)
    check(`${name} is gone`, false, 'the route still answered')
  } catch (e) {
    check(`${name} is gone`, e.status === 404, `status ${e.status}: ${e.message}`)
  }
}

const main = async () => {
  // --- the removed routes ------------------------------------------------
  await signIn('tom@meridiancpa.com')
  await gone('POST /fields/:id/confirm', 'POST', '/fields/1/confirm', {})
  await gone('POST /fields/:id/dispute', 'POST', '/fields/1/dispute', {})
  await gone('POST /fields/:id/propose', 'POST', '/fields/1/propose', { value: 1 })
  await gone('GET /proposals', 'GET', '/proposals')
  await gone('POST /proposals/:id/resolve', 'POST', '/proposals/1/resolve', {})

  // --- nobody advertises a capability with no screen ---------------------
  const dead = ['confirm_value', 'dispute_value', 'propose_correction']
  const matrix = await call('GET', '/admin/permission-matrix')
  const caps = matrix.capabilities || []
  check(
    'the matrix no longer lists confirm / dispute / propose',
    !caps.some((c) => dead.includes(c.key || c)),
    JSON.stringify(caps.slice(0, 3))
  )
  check('the matrix still has capabilities', caps.length > 20, String(caps.length))

  for (const [email, label] of [
    ['tom@meridiancpa.com', 'Tom'],
    ['marcus@meridiancpa.com', 'Marcus'],
    ['jess@meridiancpa.com', 'Jess'],
    ['dana@meridiancpa.com', 'Dana'],
    ['sam@brightharbor.com', 'Sam'],
    ['elena@example.com', 'Elena'],
  ]) {
    const me = await signIn(email)
    const can = me.user?.capabilities || me.capabilities || []
    check(`${label} holds none of the three`, !can.some((c) => dead.includes(c)), can.join(','))
  }

  // --- the screens that read fields still get what they read -------------
  await signIn('tom@meridiancpa.com')
  const list = await call('GET', '/returns')
  const rid = (list.items || list)[0].id
  const fields = await call('GET', `/returns/${rid}/fields`)
  const f = (fields.items || fields).find((x) => x.actions)
  check('a field still carries its actions', !!f, 'no field had an actions object')
  if (f) {
    const keys = Object.keys(f.actions).sort()
    check(
      'actions are exactly the staff ones',
      keys.join(',') === 'edit,lock,reopen,verify',
      keys.join(',')
    )
    const hist = await call('GET', `/fields/${f.id}/history`)
    check('history still returns revisions', Array.isArray(hist.revisions), typeof hist.revisions)
    check('history no longer carries pending_proposals', !('pending_proposals' in hist))
    const trace = await call('GET', `/fields/${f.id}/trace`)
    check('the trace still resolves', !!trace, 'nothing came back')
  }

  // --- the dashboards all still build ------------------------------------
  for (const [email, label] of [
    ['tom@meridiancpa.com', "Tom's dashboard"],
    ['marcus@meridiancpa.com', "Marcus's dashboard"],
    ['jess@meridiancpa.com', "Jess's dashboard"],
    ['dana@meridiancpa.com', "Dana's dashboard"],
    ['elena@example.com', "Elena's home"],
  ]) {
    await signIn(email)
    try {
      const d = await call('GET', '/dashboard')
      check(`${label} builds`, !!d.mode || !!d.focus || !!d.counts, JSON.stringify(d).slice(0, 80))
    } catch (e) {
      check(`${label} builds`, false, e.message)
    }
  }

  // --- the client's own screens ------------------------------------------
  await signIn('elena@example.com')
  for (const p of ['/documents', '/threads']) {
    try {
      await call('GET', p)
      check(`a client can still GET ${p}`, true)
    } catch (e) {
      check(`a client can still GET ${p}`, false, `${e.status} ${e.message}`)
    }
  }

  // Messages is the only way a client can raise anything now, so reading the
  // conversation is not enough — they have to be able to answer it.
  await signIn('sam@brightharbor.com')
  const threads = await call('GET', '/threads')
  const thread = (threads.items || threads)[0]
  try {
    await call('POST', `/threads/${thread.id}/messages`, { body: 'Is this right?' })
    check('a client can reply to their conversation', true)
  } catch (e) {
    check('a client can reply to their conversation', false, `${e.status} ${e.message}`)
  }
  try {
    const rets = await call('GET', '/returns')
    await call('POST', '/threads', {
      return_id: (rets.items || rets)[0].id,
      subject: 'A question',
      body: 'Hello',
    })
    check('a client can start a conversation', true)
  } catch (e) {
    check('a client can start a conversation', false, `${e.status} ${e.message}`)
  }

  // And the other half of that: an internal note is still firm-only.
  try {
    const rets = await call('GET', '/returns')
    await call('POST', '/threads', {
      return_id: (rets.items || rets)[0].id,
      subject: 'Internal',
      visibility: 'internal',
      body: 'Note',
    })
    check('a client still cannot write an internal note', false, 'it was allowed')
  } catch (e) {
    check('a client still cannot write an internal note', e.status === 403, `status ${e.status}`)
  }

  out.forEach((l) => console.log(l))
  const failed = out.filter((l) => l.startsWith('FAIL')).length
  console.log(`\n${out.length - failed}/${out.length} passed`)
  process.exit(failed ? 1 : 0)
}

main().catch((e) => {
  console.error('threw:', e)
  process.exit(1)
})
