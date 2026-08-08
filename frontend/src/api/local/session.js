/**
 * Who is signed in, what they may do, and which rows they may see.
 *
 * This is the port of `deps.py`. The important part is `visibleReturns()` —
 * one place decides row-level scope, exactly as the server had it, so no screen
 * can widen its own view by asking a different question.
 */
import { CAPABILITY_REASONS, ROLES, ROLE_SCOPE, SCOPE_DESCRIPTION, db, get, many } from './db'

const KEY = 'taxflow.session'

let session = { userId: null, role: null }

export class ApiError extends Error {
  constructor(status, detail) {
    super(typeof detail === 'string' ? detail : detail?.message || `Request failed (${status})`)
    this.status = status
    this.payload = { detail }
    this.capability = typeof detail === 'object' ? detail?.capability : undefined
  }
}

export function restore() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return false
    const saved = JSON.parse(raw)
    if (!get('user', saved.userId)) return false
    session = saved
    return true
  } catch {
    return false
  }
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(session)) } catch { /* private mode */ }
}

export function setSession(userId, role) {
  session = { userId, role }
  persist()
}

export function clearSession() {
  session = { userId: null, role: null }
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
}

export const currentUserId = () => session.userId
export const currentRole = () => session.role

export function requireUser() {
  const u = get('user', session.userId)
  if (!u) throw new ApiError(401, 'Not signed in')
  return u
}

export const rolesOf = (userId) => many('rolesByUser', userId)

export function can(capability) {
  return Boolean(ROLES[session.role]?.can?.includes(capability))
}

export const isFirm = () => ROLES[session.role]?.side === 'firm'

/**
 * Refusals carry the reason a person would actually want, not a status code.
 * The UI shows this text verbatim.
 */
export function require_(capability) {
  if (!can(capability)) {
    throw new ApiError(403, {
      message: CAPABILITY_REASONS[capability] || 'You do not have permission to do that.',
      capability,
    })
  }
}

/**
 * Which returns this session may see at all.
 *
 * firm      — everything (reviewer, administrator)
 * assigned  — returns they prepare or review (preparer, seasonal)
 * own       — returns belonging to a client they are the contact for
 *
 * Separation of duties is about authority, not visibility: a reviewer can see a
 * stuck return before it reaches them, because a reviewer who can't see it
 * can't help with it.
 */
export function visibleReturns() {
  const me = requireUser()
  const scope = ROLE_SCOPE[session.role]
  if (scope === 'firm') return db.returns
  if (scope === 'assigned') {
    return db.returns.filter((r) => r.preparer_id === me.id || r.reviewer_id === me.id)
  }
  const mine = new Set(many('clientsByContact', me.id).map((c) => c.id))
  return db.returns.filter((r) => mine.has(r.client_id))
}

export function visibleReturnIds() {
  return new Set(visibleReturns().map((r) => r.id))
}

/** Fetch a return, or refuse in the same way the server did. */
export function getVisibleReturn(id) {
  const ret = get('return', Number(id))
  if (!ret) throw new ApiError(404, 'Return not found')
  if (!visibleReturnIds().has(ret.id)) {
    // Deliberately 404, not 403 — confirming a return exists is itself a leak.
    throw new ApiError(404, 'Return not found')
  }
  return ret
}

export function scopeDescription() {
  return SCOPE_DESCRIPTION[ROLE_SCOPE[session.role]]
}
