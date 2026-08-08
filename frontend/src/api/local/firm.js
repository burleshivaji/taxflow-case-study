/**
 * The administrator's console — the port of `firm.py`.
 *
 * Dana runs the practice: she opens client accounts, keeps their details right,
 * assigns and reassigns work, invites staff and resets access. She never touches
 * a figure and never reads a document. Every change here is written to the audit
 * trail, because "who changed this client's address" is a real question.
 */
import { ROLES, db, get, iso, many, meta, newId, reindex } from './db'
import { ApiError, currentRole, currentUserId, require_, requireUser, rolesOf } from './session'
import * as S from './serialize'

const now = () => new Date().toISOString()

// The audit trail lives in memory alongside everything else.
const audit = []
function log(action, objectType, objectId, { before = null, after = null, note = null } = {}) {
  audit.unshift({
    id: audit.length + 1,
    action,
    object_type: objectType,
    object_id: objectId,
    before: before == null ? null : String(before),
    after: after == null ? null : String(after),
    note,
    actor: S.userBrief(get('user', currentUserId())),
    actor_role: ROLES[currentRole()]?.label,
    created_at: now(),
  })
}

// ------------------------------------------------------------------ clients ----
export function listClients(q = {}) {
  require_('manage_client_account')
  let rows = db.clients
  if (q.q) {
    const n = String(q.q).toLowerCase()
    rows = rows.filter((c) => c.name?.toLowerCase().includes(n) || c.contact_email?.toLowerCase().includes(n))
  }
  return {
    items: rows.map((c) => {
      const contact = get('user', c.primary_contact_id)
      const rets = db.returns.filter((r) => r.client_id === c.id)
      return {
        id: c.id,
        name: c.name,
        kind: c.kind,
        entity_type: c.entity_type,
        segment: c.segment,
        city: c.city,
        state: c.state,
        phone: c.phone,
        email: c.contact_email,
        address_line: c.address,
        postal_code: c.postal_code,
        // Only ever the last four. There is no endpoint that can leak a full one.
        tin_last4: c.tin_last4,
        tin_kind: c.tin_kind,
        contact: S.userBrief(contact),
        returns: rets.map((r) => ({
          id: r.id,
          tax_year: r.tax_year,
          stage: S.stageView(r.stage),
          preparer: S.userBrief(get('user', r.preparer_id)),
          reviewer: S.userBrief(get('user', r.reviewer_id)),
        })),
      }
    }),
    total: rows.length,
  }
}

export function createClient(body) {
  require_('create_client_account')
  const contact = {
    id: newId('user'),
    full_name: body.contact_name,
    email: body.email,
    title: null,
    avatar_hue: Math.floor(Math.random() * 360),
    is_active: true,
    has_completed_onboarding: false,
  }
  db.users.push(contact)
  db.userRoles.push({
    id: newId('user'),
    user_id: contact.id,
    role: body.kind === 'business' ? 'business_owner' : 'individual',
    scope_label: body.name,
    is_default: true,
  })

  const client = {
    id: newId('client'),
    name: body.name,
    kind: body.kind || 'individual',
    entity_type: body.entity_type || null,
    segment: 'new',
    city: body.city || null,
    state: body.state || null,
    phone: body.phone || null,
    contact_email: body.email,
    address: body.address_line || null,
    postal_code: body.postal_code || null,
    tin_last4: null,
    tin_kind: body.kind === 'business' ? 'EIN' : 'SSN',
    primary_contact_id: contact.id,
  }
  db.clients.push(client)

  const ret = {
    id: newId('return'),
    client_id: client.id,
    tax_year: body.tax_year || 2025,
    form_type: body.form_type || (body.kind === 'business' ? '1120S' : '1040'),
    stage: 'intake',
    complexity: 'standard',
    due_date: `${(body.tax_year || 2025) + 1}-04-15`,
    preparer_id: body.preparer_id || null,
    reviewer_id: null,
    blocked_reason: null,
    updated_at: now(),
    created_at: now(),
  }
  db.returns.push(ret)

  // A new client with no onboarding is a blank screen on day one.
  const steps = [
    ['welcome', 'Welcome to TaxFlow', 'A quick tour of where everything is.', 'Start', '/home'],
    ['documents', 'Send us your documents', 'W-2s, 1099s, anything you were given for the year.', 'Upload', `/returns/${ret.id}/documents`],
    ['questions', 'Answer a few questions', 'These decide which parts of the return apply to you.', 'Answer', `/returns/${ret.id}/questionnaire`],
    ['review', 'Check your figures', 'Everything we read off your documents, in plain language.', 'Review', `/returns/${ret.id}/review`],
  ]
  steps.forEach(([key, title, description, cta, route], i) => {
    db.onboarding.push({
      id: newId('user'), user_id: contact.id, key, title, description,
      status: 'todo', sort_order: i, cta_label: cta, cta_route: route,
    })
  })

  reindex()
  log('client.create', 'client', client.id, { after: client.name })
  return { client_id: client.id, return_id: ret.id, contact: S.userBrief(contact) }
}

export function updateClient(clientId, body) {
  require_('manage_client_account')
  const c = get('client', Number(clientId))
  if (!c) throw new ApiError(404, 'Client not found')
  const map = {
    email: 'contact_email', phone: 'phone', address_line: 'address',
    city: 'city', state: 'state', postal_code: 'postal_code', name: 'name',
    entity_type: 'entity_type', segment: 'segment',
  }
  Object.entries(body).forEach(([k, v]) => {
    const target = map[k]
    if (!target || v === undefined) return
    const before = c[target]
    if (before === v) return
    c[target] = v
    log(`client.update.${k}`, 'client', c.id, { before, after: v })
  })
  reindex()
  return listClients().items.find((x) => x.id === c.id)
}

// -------------------------------------------------------------- assignment ----
export function assignReturn(returnId, body) {
  require_('reassign_staff')
  const ret = get('return', Number(returnId))
  if (!ret) throw new ApiError(404, 'Return not found')

  if (body.preparer_id !== undefined) {
    const u = get('user', body.preparer_id)
    const roles = u ? rolesOf(u.id).map((r) => r.role) : []
    // Refuse the wrong role rather than silently accepting it — a reviewer in
    // the preparer slot is a staffing error nobody would notice later.
    if (u && !roles.some((r) => ['preparer', 'seasonal'].includes(r))) {
      throw new ApiError(409, `${u.full_name} doesn’t hold a preparer role.`)
    }
    log('return.assign.preparer', 'return', ret.id, {
      before: get('user', ret.preparer_id)?.full_name, after: u?.full_name,
    })
    ret.preparer_id = body.preparer_id
  }

  if (body.reviewer_id !== undefined) {
    const u = get('user', body.reviewer_id)
    const roles = u ? rolesOf(u.id).map((r) => r.role) : []
    if (u && !roles.includes('reviewer')) {
      throw new ApiError(409, `${u.full_name} doesn’t hold the reviewer role.`)
    }
    log('return.assign.reviewer', 'return', ret.id, {
      before: get('user', ret.reviewer_id)?.full_name, after: u?.full_name,
    })
    ret.reviewer_id = body.reviewer_id
  }

  ret.updated_at = now()
  return S.returnRow(ret)
}

export function remind(returnId, body = {}) {
  require_('send_reminder')
  const ret = get('return', Number(returnId))
  if (!ret) throw new ApiError(404, 'Return not found')
  const client = get('client', ret.client_id)

  const t = {
    id: newId('thread'),
    return_id: ret.id,
    subject: body.subject || 'A reminder about your outstanding items',
    visibility: 'shared',
    topic: 'reminder',
    status: 'awaiting_client',
    next_action_side: 'client',
    next_action_user_id: client?.primary_contact_id || null,
    document_id: null,
    field_id: null,
    created_at: now(),
    updated_at: now(),
  }
  db.threads.push(t)
  db.messages.push({
    id: newId('message'),
    thread_id: t.id,
    author_id: currentUserId(),
    body: body.body || 'Just a nudge — we’re still waiting on a couple of things to carry on with your return.',
    is_internal: false,
    created_at: now(),
  })
  reindex()
  log('return.remind', 'return', ret.id, { after: client?.name })
  return { sent: true, simulated: true, thread: S.threadDetail(t) }
}

export function reassignTask(taskId, body) {
  require_('reassign_staff')
  const t = get('task', Number(taskId))
  if (!t) throw new ApiError(404, 'Task not found')
  const before = get('user', t.owner_id)?.full_name
  t.owner_id = body.owner_id
  log('task.reassign', 'task', t.id, { before, after: get('user', body.owner_id)?.full_name })
  return S.taskRow(t)
}

// ---------------------------------------------------------------- the team ----
/** A bare array — every screen that reads this filters or maps it directly. */
export function listUsers() {
  require_('manage_users')
  return db.users.map((u) => {
    const roles = rolesOf(u.id)
    const assigned = db.returns.filter((r) => r.preparer_id === u.id || r.reviewer_id === u.id)
    return {
      ...S.userBrief(u),
      is_active: u.is_active !== false,
      roles: roles.map((r) => ({
        key: r.role, label: ROLES[r.role]?.label, scope: r.scope_label, is_default: r.is_default,
      })),
      assigned: assigned.length,
    }
  })
}

const findUser = (id) => listUsers().find((x) => x.id === Number(id))

export function inviteUser(body) {
  require_('manage_users')
  if (db.users.some((u) => (u.email || '').toLowerCase() === String(body.email).toLowerCase())) {
    throw new ApiError(409, 'Someone already has that email address.')
  }
  const u = {
    id: newId('user'),
    full_name: body.full_name,
    email: body.email,
    title: body.title || null,
    avatar_hue: Math.floor(Math.random() * 360),
    is_active: true,
    has_completed_onboarding: true,
  }
  db.users.push(u)
  ;(body.roles || []).forEach((role, i) => {
    db.userRoles.push({
      id: newId('user'), user_id: u.id, role,
      scope_label: ROLES[role]?.summary || null, is_default: i === 0,
    })
  })
  reindex()
  log('user.invite', 'user', u.id, { after: u.email })
  return findUser(u.id)
}

export function updateUser(userId, body) {
  require_('manage_users')
  const u = get('user', Number(userId))
  if (!u) throw new ApiError(404, 'User not found')
  if (body.is_active !== undefined) {
    log('user.active', 'user', u.id, { before: u.is_active, after: body.is_active })
    u.is_active = body.is_active
  }
  if (body.title !== undefined) u.title = body.title
  if (body.full_name !== undefined) u.full_name = body.full_name
  return findUser(u.id)
}

export function setUserRoles(userId, body) {
  require_('manage_users')
  const u = get('user', Number(userId))
  if (!u) throw new ApiError(404, 'User not found')
  db.userRoles = db.userRoles.filter((r) => r.user_id !== u.id)
  ;(body.roles || []).forEach((role, i) => {
    db.userRoles.push({
      id: newId('user'), user_id: u.id, role,
      scope_label: ROLES[role]?.summary || null, is_default: i === 0,
    })
  })
  reindex()
  log('user.roles', 'user', u.id, { after: (body.roles || []).join(', ') })
  return findUser(u.id)
}

export function resetAccess(userId) {
  require_('reset_account_access')
  const u = get('user', Number(userId))
  if (!u) throw new ApiError(404, 'User not found')
  log('user.reset_access', 'user', u.id, { after: 'link sent' })
  return {
    sent: true,
    simulated: true,
    note: 'No email was sent. In a real build this would issue a single-use link.',
  }
}

// ------------------------------------------------------------ firm settings ----
const settings = {
  firm_name: 'Meridian CPA',
  require_reviewer_signoff: true,
  reminder_lead_days: 7,
  default_reviewer_id: null,
  updated_at: now(),
}

export function getSettings() {
  require_('manage_firm_settings')
  return {
    ...settings,
    default_reviewer: S.userBrief(get('user', settings.default_reviewer_id)),
    reviewers: db.users
      .filter((u) => rolesOf(u.id).some((r) => r.role === 'reviewer'))
      .map(S.userBrief),
  }
}

export function updateSettings(body) {
  require_('manage_firm_settings')
  if (body.default_reviewer_id !== undefined && body.default_reviewer_id !== null) {
    const u = get('user', body.default_reviewer_id)
    if (!u || !rolesOf(u.id).some((r) => r.role === 'reviewer')) {
      throw new ApiError(409, {
        message: 'The default sign-off must go to someone holding the reviewer role.',
      })
    }
  }
  Object.entries(body).forEach(([k, v]) => {
    if (!(k in settings) || v === undefined || k === 'updated_at') return
    if (settings[k] === v) return
    log(`settings.${k}`, 'firm', 0, { before: settings[k], after: v })
    settings[k] = v
  })
  settings.updated_at = now()
  return getSettings()
}

// -------------------------------------------------------------- audit trail ----
export function auditLog(q = {}) {
  require_('manage_firm_settings')
  let rows = audit
  if (q.object_type) rows = rows.filter((r) => r.object_type === q.object_type)
  return rows.slice(0, Number(q.limit) || 100)
}
