/**
 * The router. Turns a path and a method into an answer, in place of the network.
 *
 * `client.js` calls `handle()` instead of `fetch()`. Everything above it — every
 * page, every hook — is untouched and still believes it is talking to an API,
 * which is the point: the interface was never the part that needed a server.
 */
import { load } from './db'
import { ApiError, restore } from './session'
import * as R from './routes'
import * as F from './firm'
import { dashboard } from './dashboard'

export { ApiError, restore as restoreSession }
export const resetData = () => load()

// Each route is [method, pattern, handler]. `:x` captures a path segment.
const ROUTES = [
  // identity
  ['POST', '/auth/login', (p, b) => R.login(b)],
  ['POST', '/auth/token', (p, b) => R.login(b)],
  ['GET', '/auth/me', () => R.me()],
  ['POST', '/auth/switch-role', (p, b) => R.switchRole(b)],
  ['GET', '/auth/demo-users', () => R.demoUsers()],

  // dashboard
  ['GET', '/dashboard', () => dashboard()],

  // returns
  ['GET', '/returns', (p, b, q) => R.listReturns(q)],
  ['GET', '/returns-by-stage', () => R.returnsByStage()],
  ['GET', '/returns/:id', (p) => R.getReturn(p.id)],
  ['GET', '/returns/:id/events', (p) => R.returnEvents(p.id)],
  ['GET', '/returns/:id/fields', (p, b, q) => R.returnFields(p.id, q)],
  ['GET', '/returns/:id/questionnaire', (p) => R.returnQuestionnaire(p.id)],

  // fields
  ['GET', '/fields/:id/trace', (p) => R.fieldTrace(p.id)],
  ['GET', '/fields/:id/history', (p) => R.fieldHistory(p.id)],
  ['PATCH', '/fields/:id', (p, b) => R.updateField(p.id, b)],
  ['POST', '/fields/:id/verify', (p, b) => R.verifyField(p.id, b)],
  ['POST', '/fields/:id/lock', (p, b) => R.lockField(p.id, b)],
  ['POST', '/fields/:id/reopen', (p, b) => R.reopenField(p.id, b)],
  // confirm, dispute, propose and the proposal queue lived here. They were the
  // client's side of a figure, and the figures are firm-only now.

  // documents
  ['GET', '/documents', (p, b, q) => R.listDocuments(q)],
  ['POST', '/documents', (p, b) => R.uploadDocument(b)],
  ['GET', '/documents/:id', (p) => R.getDocument(p.id)],

  // tasks
  ['GET', '/tasks', (p, b, q) => R.listTasks(q)],
  ['PATCH', '/tasks/:id/reassign', (p, b) => F.reassignTask(p.id, b)],
  ['PATCH', '/tasks/:id', (p, b) => R.updateTask(p.id, b)],

  // conversations
  ['GET', '/threads', (p, b, q) => R.listThreads(q)],
  ['POST', '/threads', (p, b) => R.createThread(b)],
  ['GET', '/threads/:id', (p) => R.getThread(p.id)],
  ['PATCH', '/threads/:id', (p, b) => R.updateThread(p.id, b)],
  ['POST', '/threads/:id/messages', (p, b) => R.postMessage(p.id, b)],

  // questionnaire
  ['PATCH', '/questionnaire/:id', (p, b) => R.answerQuestion(p.id, b)],

  // AI
  ['GET', '/ai/outputs', (p, b, q) => R.aiOutputs(q)],
  ['GET', '/ai/queue', (p, b, q) => R.aiQueue(q)],
  ['GET', '/ai/outputs/:id', (p) => R.aiOutput(p.id)],
  ['POST', '/ai/outputs/:id/accept', (p, b) => R.acceptOutput(p.id, b)],
  ['POST', '/ai/outputs/:id/reject', (p, b) => R.rejectOutput(p.id, b)],
  ['POST', '/ai/outputs/:id/correct', (p, b) => R.correctOutput(p.id, b)],
  ['POST', '/ai/outputs/:id/flag', (p, b) => R.flagOutput(p.id, b)],
  ['POST', '/ai/outputs/:id/request-clarification', (p, b) => R.requestClarification(p.id, b)],
  ['POST', '/ai/documents/:id/reextract', (p) => R.reextract(p.id)],

  // finding things
  ['GET', '/search', (p, b, q) => R.search(q)],
  ['GET', '/context/:type/:id', (p) => R.context(p.type, p.id)],

  // onboarding
  ['GET', '/onboarding', () => R.onboarding()],
  ['POST', '/onboarding/reset', () => R.resetOnboarding()],
  ['PATCH', '/onboarding/:id', (p, b) => R.updateOnboardingStep(p.id, b)],

  // the firm
  ['GET', '/firm/clients', (p, b, q) => F.listClients(q)],
  ['POST', '/firm/clients', (p, b) => F.createClient(b)],
  ['PATCH', '/firm/clients/:id', (p, b) => F.updateClient(p.id, b)],
  ['POST', '/firm/returns/:id/assign', (p, b) => F.assignReturn(p.id, b)],
  ['POST', '/firm/returns/:id/remind', (p, b) => F.remind(p.id, b)],
  ['GET', '/firm/users', () => F.listUsers()],
  ['POST', '/firm/users', (p, b) => F.inviteUser(b)],
  ['POST', '/firm/users/:id/roles', (p, b) => F.setUserRoles(p.id, b)],
  ['POST', '/firm/users/:id/reset-access', (p) => F.resetAccess(p.id)],
  ['PATCH', '/firm/users/:id', (p, b) => F.updateUser(p.id, b)],
  ['GET', '/firm/settings', () => F.getSettings()],
  ['PATCH', '/firm/settings', (p, b) => F.updateSettings(b)],

  // reference
  ['GET', '/admin/audit', (p, b, q) => F.auditLog(q)],
  ['GET', '/admin/users', () => F.listUsers()],
  ['GET', '/admin/permission-matrix', () => R.permissionMatrix()],
  ['GET', '/meta/stages', () => R.metaStages()],
  ['GET', '/meta/roles', () => R.metaRoles()],
  ['GET', '/meta/field-states', () => R.metaFieldStates()],
  ['GET', '/meta/document-statuses', () => R.metaDocStatuses()],
  ['GET', '/meta/task-statuses', () => R.metaTaskStatuses()],
  ['GET', '/meta/confidence-bands', () => R.metaConfidenceBands()],
  ['GET', '/meta/capabilities', () => R.metaCapabilities()],
]

/** Longest literal prefix first, so /tasks/:id/reassign beats /tasks/:id. */
const COMPILED = ROUTES.map(([method, pattern, handler]) => {
  const parts = pattern.split('/').filter(Boolean)
  return {
    method,
    parts,
    handler,
    literals: parts.filter((s) => !s.startsWith(':')).length,
    length: parts.length,
  }
}).sort((a, b) => b.length - a.length || b.literals - a.literals)

function match(method, path) {
  const segs = path.split('/').filter(Boolean)
  for (const route of COMPILED) {
    if (route.method !== method) continue
    if (route.parts.length !== segs.length) continue
    const params = {}
    let ok = true
    for (let i = 0; i < segs.length; i++) {
      const p = route.parts[i]
      if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(segs[i])
      else if (p !== segs[i]) { ok = false; break }
    }
    if (ok) return { route, params }
  }
  return null
}

function parseQuery(qs) {
  const out = {}
  if (!qs) return out
  new URLSearchParams(qs).forEach((value, key) => {
    if (key in out) out[key] = [].concat(out[key], value)
    else out[key] = value
  })
  return out
}

/**
 * The one entry point. Async so callers keep their `await` and their loading
 * states — a store that answered instantly would hide every spinner the UI
 * was built around, and those matter on a slower machine.
 */
export async function handle(path, { method = 'GET', body } = {}) {
  const [rawPath, qs] = String(path).split('?')
  const found = match(method, rawPath)
  if (!found) throw new ApiError(404, `No route for ${method} ${rawPath}`)

  // A tick of latency, so optimistic UI and spinners behave as they did.
  await new Promise((r) => setTimeout(r, 0))

  try {
    return found.route.handler(found.params, body || {}, parseQuery(qs))
  } catch (e) {
    if (e instanceof ApiError) throw e
    // A bug in here should look like a server error, not a blank screen.
    throw new ApiError(500, e?.message || 'Something went wrong.')
  }
}
