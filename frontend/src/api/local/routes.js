/**
 * Every endpoint the interface calls, answered in the browser.
 *
 * This is the port of the FastAPI routers. Reads are selectors over the loaded
 * dataset; writes mutate it and the next read reflects the change, so the app
 * behaves exactly as it did against a server — including refusing things the
 * current role may not do, with the same wording.
 */
import {
  CAPABILITY_REASONS, ROLES, STAGES, STAGE_BY_KEY, TASK_STATUS_BY_KEY,
  db, get, iso, many, meta, newId, reindex, roleCannot, stageIndex,
} from './db'
import {
  ApiError, can, clearSession, currentRole, currentUserId, getVisibleReturn,
  isFirm, require_, requireUser, rolesOf, setSession, visibleReturnIds, visibleReturns,
} from './session'
import * as S from './serialize'
import { sortKey } from './priority'

const now = () => new Date().toISOString()
const today = () => now().slice(0, 10)

const page = (rows, p = 1, size = 40) => ({
  items: rows.slice((p - 1) * size, (p - 1) * size + size),
  total: rows.length,
  page: p,
  page_size: size,
  pages: Math.max(1, Math.ceil(rows.length / size)),
})

const countBy = (rows, fn) => {
  const out = {}
  rows.forEach((r) => { const k = fn(r); if (k != null) out[k] = (out[k] || 0) + 1 })
  return out
}

// ============================================================== identity ====
export function login({ email }) {
  const u = db.users.find((x) => (x.email || '').toLowerCase() === String(email).trim().toLowerCase())
  if (!u) throw new ApiError(401, 'No account with that email address.')
  if (u.is_active === false) throw new ApiError(403, 'That account has been deactivated.')
  const roles = rolesOf(u.id)
  const def = roles.find((r) => r.is_default) || roles[0]
  if (!def) throw new ApiError(403, 'That account has no role assigned.')
  setSession(u.id, def.role)
  return { access_token: `local.${u.id}.${def.role}`, token_type: 'bearer', user: S.userFull(u, def.role) }
}

export function me() {
  const u = requireUser()
  return S.userFull(u, currentRole())
}

export function switchRole({ role }) {
  const u = requireUser()
  if (!rolesOf(u.id).some((r) => r.role === role)) {
    throw new ApiError(403, 'You do not hold that role.')
  }
  setSession(u.id, role)
  return { user: S.userFull(u, role) }
}

/**
 * One-click logins so anyone reviewing this prototype can see every role
 * without hunting for credentials. Returns a bare array — the login screen
 * filters it directly.
 */
const DEMO_ACCOUNTS = [
  'dana@meridiancpa.com',
  'marcus@meridiancpa.com',
  'tom@meridiancpa.com',
  'jess@meridiancpa.com',
  'elena@example.com',
  'sam@brightharbor.com',
]

export function demoUsers() {
  return DEMO_ACCOUNTS
    .map((email) => db.users.find((u) => (u.email || '').toLowerCase() === email))
    .filter((u) => u && u.is_active !== false && rolesOf(u.id).length)
    .map((u) => {
      const roles = rolesOf(u.id)
      const primary = (roles.find((r) => r.is_default) || roles[0]).role
      return {
        email: u.email,
        password: 'demo1234',
        name: u.full_name,
        title: u.title,
        roles: roles
          .filter((r) => ROLES[r.role])
          .map((r) => ({ key: r.role, label: ROLES[r.role].label, scope: r.scope_label })),
        primary_role: primary,
        side: ROLES[primary]?.side || 'client',
        blurb: ROLES[primary]?.summary || '',
      }
    })
}

export const logout = () => { clearSession(); return null }

// =============================================================== returns ====
export function listReturns(q = {}) {
  let rows = visibleReturns()

  if (q.stage) rows = rows.filter((r) => r.stage === q.stage)
  if (q.blocked === 'true' || q.blocked === true) rows = rows.filter((r) => r.blocked_reason)
  if (q.mine === 'true' || q.mine === true) {
    const meId = currentUserId()
    rows = rows.filter((r) => r.preparer_id === meId || r.reviewer_id === meId)
  }
  if (q.q) {
    const n = String(q.q).toLowerCase()
    rows = rows.filter((r) => {
      const c = get('client', r.client_id)
      return c?.name?.toLowerCase().includes(n) ||
        String(r.tax_year).includes(n) ||
        r.form_type?.toLowerCase().includes(n)
    })
  }

  let mapped = rows.map((r) => S.returnRow(r))
  if (q.band) mapped = mapped.filter((r) => r.priority?.band === q.band)

  const sorters = {
    priority: sortKey,
    due: (a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')),
    client: (a, b) => a.client.name.localeCompare(b.client.name),
    stage: (a, b) => a.stage.order - b.stage.order,
    updated: (a, b) => String(b.updated_at).localeCompare(String(a.updated_at)),
  }
  mapped.sort(sorters[q.sort] || sorters.priority)

  const out = page(mapped, Number(q.page) || 1, Number(q.page_size) || 25)
  out.facets = {
    stage: countBy(mapped, (r) => r.stage.key),
    band: countBy(mapped, (r) => r.priority?.band),
  }
  return out
}

export function getReturn(id) {
  return S.returnDetail(getVisibleReturn(id))
}

export function returnEvents(id) {
  const ret = getVisibleReturn(id)
  let rows = many('eventsByReturn', ret.id)
  // Internal notes never reach a client, whatever the URL says.
  if (!isFirm()) rows = rows.filter((e) => e.visibility !== 'internal')
  return rows
    .slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map(S.eventRow)
}

export function returnsByStage() {
  const rows = visibleReturns().map((r) => S.returnRow(r))
  return STAGES.map((s) => ({
    ...S.stageView(s.key),
    count: rows.filter((r) => r.stage.key === s.key).length,
    returns: rows.filter((r) => r.stage.key === s.key).slice(0, 6),
  }))
}

// ================================================================ fields ====
export function returnFields(id, q = {}) {
  const ret = getVisibleReturn(id)
  let rows = many('fieldsByReturn', ret.id)
  if (q.state) rows = rows.filter((f) => f.state === q.state)
  if (q.low_confidence === 'true') {
    rows = rows.filter((f) => f.confidence != null && f.confidence < 0.85)
  }
  if (q.q) {
    const n = String(q.q).toLowerCase()
    rows = rows.filter((f) => f.label.toLowerCase().includes(n) || String(f.line_ref).toLowerCase().includes(n))
  }
  const mapped = rows
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id)
    .map(S.fieldRow)

  // Grouped by the part of the return they belong to, with the running total
  // and how much of each section is still unchecked.
  const sections = [...new Set(mapped.map((f) => f.section))].map((name) => {
    const items = mapped.filter((f) => f.section === name)
    return {
      name,
      items,
      count: items.length,
      total_value: Math.round(items.reduce((s, f) => s + (f.value || 0), 0) * 100) / 100,
      unverified: items.filter((f) => !['verified', 'locked'].includes(f.state)).length,
    }
  })

  return {
    items: mapped,
    sections,
    summary: {
      total: mapped.length,
      verified: mapped.filter((f) => f.state === 'verified').length,
      locked: mapped.filter((f) => f.state === 'locked').length,
      ai_suggested: mapped.filter((f) => f.state === 'ai_suggested').length,
      needs_approval: mapped.filter((f) => f.state === 'needs_approval').length,
      low_confidence: mapped.filter((f) => f.confidence != null && f.confidence < 0.85).length,
    },
  }
}

export function fieldTrace(fieldId) {
  const f = get('field', Number(fieldId))
  if (!f) throw new ApiError(404, 'Field not found')
  getVisibleReturn(f.return_id)
  return S.fieldTrace(f)
}

export function fieldHistory(fieldId) {
  const f = get('field', Number(fieldId))
  if (!f) throw new ApiError(404, 'Field not found')
  getVisibleReturn(f.return_id)
  const revisions = many('revisionsByField', f.id)
    .slice()
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .map(S.revisionRow)
  return { field: S.fieldRow(f), revisions }
}

function mustField(fieldId) {
  const f = get('field', Number(fieldId))
  if (!f) throw new ApiError(404, 'Field not found')
  getVisibleReturn(f.return_id)
  return f
}

function record(f, kind, before, after, extra = {}) {
  const rev = {
    id: newId('revision'),
    field_id: f.id,
    return_id: f.return_id,
    kind,
    previous_value: before,
    new_value: after,
    actor_id: currentUserId(),
    actor_role: currentRole(),
    created_at: now(),
    status: null,
    reason: null,
    note: null,
    resolved_by_id: null,
    resolved_at: null,
    resolution_note: null,
    document_id: null,
    ...extra,
  }
  db.revisions.push(rev)
  reindex()
  return rev
}

export function updateField(fieldId, body) {
  require_('edit_working_value')
  const f = mustField(fieldId)
  if (f.state === 'locked') {
    throw new ApiError(409, f.locked_reason || 'This value was locked after approval.')
  }
  if (f.state === 'calculated') {
    throw new ApiError(409, 'This line is calculated from others. Change one of those instead.')
  }
  const before = f.value
  f.prior_value = before
  f.value = Number(body.value)
  f.state = 'editable'
  f.confidence = null
  f.origin = 'manual'
  record(f, 'preparer_edit', before, f.value, { note: body.note || 'Edited by hand' })
  touchReturn(f.return_id)
  return S.fieldRow(f)
}

export function verifyField(fieldId, body = {}) {
  require_('verify_value')
  const f = mustField(fieldId)
  f.state = 'verified'
  f.verified_by_id = currentUserId()
  f.verified_at = now()
  f.confidence = null
  record(f, 'reviewer_verified', f.value, f.value, { note: body.note || 'Checked against the source document' })
  touchReturn(f.return_id)
  return S.fieldRow(f)
}

// A client used to be able to confirm a figure, dispute one, or suggest a
// different number, and a preparer resolved what came back. That was the
// client's half of the line-by-line workspace, and the workspace is firm-only
// now. The entries those actions left behind still show in a figure's history.

export function lockField(fieldId, body = {}) {
  require_('lock_value')
  const f = mustField(fieldId)
  if (f.state !== 'verified') {
    throw new ApiError(409, 'Only a checked value can be frozen.')
  }
  f.state_before_lock = f.state
  f.state = 'locked'
  f.locked_by_id = currentUserId()
  f.locked_at = now()
  f.locked_reason = body.reason || null
  record(f, 'locked', f.value, f.value, { note: body.reason || 'Frozen at sign-off' })
  return S.fieldRow(f)
}

export function reopenField(fieldId, body = {}) {
  require_('reopen_value')
  const f = mustField(fieldId)
  const reason = (body.reason || '').trim()
  // An unexplained reopen is exactly what the history exists to prevent.
  if (reason.length < 4) {
    throw new ApiError(422, 'Say why this is being reopened.')
  }
  f.state = f.state_before_lock || 'verified'
  f.locked_by_id = null
  f.locked_at = null
  f.locked_reason = null
  record(f, 'reopened', f.value, f.value, { note: reason })
  return S.fieldRow(f)
}

function touchReturn(id) {
  const r = get('return', id)
  if (r) r.updated_at = now()
}

// ============================================================= documents ====
export function listDocuments(q = {}) {
  const ids = visibleReturnIds()
  let rows = db.documents.filter((d) => ids.has(d.return_id))
  if (q.return_id) rows = rows.filter((d) => d.return_id === Number(q.return_id))
  if (!isFirm()) rows = rows.filter((d) => d.is_client_visible !== false)
  if (q.q) {
    const n = String(q.q).toLowerCase()
    rows = rows.filter((d) =>
      d.name?.toLowerCase().includes(n) ||
      d.issuer?.toLowerCase().includes(n) ||
      d.doc_type?.toLowerCase().includes(n))
  }
  const types = [].concat(q.doc_type || [])
  if (types.length) rows = rows.filter((d) => types.includes(d.doc_type))
  if (q.ocr_status) rows = rows.filter((d) => d.ocr_status === q.ocr_status)
  if (q.tax_year) rows = rows.filter((d) => d.tax_year === Number(q.tax_year))
  if (q.source) rows = rows.filter((d) => d.source === q.source)
  if (q.low_confidence === 'true') rows = rows.filter((d) => (d.ocr_confidence ?? 1) < 0.85)

  const sorters = {
    recent: (a, b) => String(b.uploaded_at).localeCompare(String(a.uploaded_at)),
    name: (a, b) => String(a.name).localeCompare(String(b.name)),
    confidence: (a, b) => (a.ocr_confidence ?? 1) - (b.ocr_confidence ?? 1),
    type: (a, b) => String(a.doc_type).localeCompare(String(b.doc_type)) ||
      String(b.uploaded_at).localeCompare(String(a.uploaded_at)),
  }
  rows.sort(sorters[q.sort] || sorters.recent)

  const mapped = rows.map(S.documentRow)
  const out = page(mapped, Number(q.page) || 1, Number(q.page_size) || 40)
  out.facets = { doc_types: countBy(mapped, (d) => d.doc_type) }
  return out
}

export function getDocument(id) {
  const d = get('document', Number(id))
  if (!d) throw new ApiError(404, 'Document not found')
  getVisibleReturn(d.return_id)
  if (!isFirm() && d.is_client_visible === false) throw new ApiError(404, 'Document not found')

  // Knowing a document exists and reading what's inside it are two different
  // permissions. An administrator gets the first and not the second.
  if (!can('open_document')) {
    return {
      ...S.documentRow(d),
      locked: true,
      locked_reason: CAPABILITY_REASONS.open_document,
      pages: [],
      feeds_into: [],
    }
  }

  const detail = S.documentDetail(d)
  detail.feeds_into = many('sourcesByDoc', d.id)
    .slice()
    .sort((a, b) => a.page_number - b.page_number)
    .map((s) => {
      const f = get('field', s.field_id)
      if (!f) return null
      return {
        source_id: s.id,
        field_id: f.id,
        line_ref: f.line_ref,
        label: f.label,
        form: f.form,
        page_number: s.page_number,
        bbox: { x: s.bbox_x, y: s.bbox_y, w: s.bbox_w, h: s.bbox_h },
        extracted_label: s.extracted_label,
        extracted_raw_value: s.extracted_raw_value,
        contribution: s.contribution == null ? null : Number(s.contribution),
        transformation: s.transformation,
        confidence: s.confidence,
        state: f.state,
        deep_link: `/returns/${d.return_id}/review?field=${f.id}`,
      }
    })
    .filter(Boolean)
  return detail
}

/**
 * Add a document to a return.
 *
 * No file is stored. The browser hands us the name, size and type, and that is
 * everything the rest of the prototype needs to behave correctly. The row is
 * real from here on: it appears in the list, it counts, and it can be opened.
 */
export function uploadDocument(body) {
  require_('upload_documents')
  const ret = getVisibleReturn(body.return_id)
  const name = (body.name || 'Untitled.pdf').slice(0, 120)

  const doc = {
    id: newId('document'),
    return_id: ret.id,
    name,
    doc_type: body.doc_type || guessType(name),
    issuer: body.issuer || 'Supplied by the client',
    tax_year: ret.tax_year,
    page_count: 1,
    size_kb: Number(body.size_kb) || 240,
    source: isFirm() ? 'firm_scan' : 'client_upload',
    uploaded_by_id: currentUserId(),
    uploaded_at: now(),
    // Freshly arrived, not yet read. The client is told exactly that.
    ocr_status: 'processing',
    ocr_confidence: null,
    is_client_visible: true,
    superseded_by_id: null,
    tags: [],
  }
  db.documents.push(doc)

  db.pages.push({
    id: newId('document'),
    document_id: doc.id,
    page_number: 1,
    ocr_text: [
      `${doc.doc_type}   ·   Tax year ${doc.tax_year}`,
      `SUPPLIED BY: ${get('user', doc.uploaded_by_id)?.full_name || 'the client'}`,
      '─'.repeat(46),
      '',
      'This document was added through the prototype. No file was stored',
      'and nothing was parsed — the text on this page is generated.',
    ].join('\n'),
    layout: null,
  })

  reindex()
  return S.documentRow(doc)
}

const DOC_TYPES = ['W-2', '1099-NEC', '1099-INT', '1099-DIV', '1099-B', '1098-T', '1098', 'K-1', '1095-A', '5498']

/** Best guess from the filename, so the client doesn't have to classify it. */
function guessType(name) {
  const n = name.toUpperCase().replace(/[^A-Z0-9]/g, '')
  for (const t of DOC_TYPES) {
    if (n.includes(t.replace(/[^A-Z0-9]/g, ''))) return t
  }
  return 'Other'
}

// ================================================================= tasks ====
export function listTasks(q = {}) {
  const ids = visibleReturnIds()
  let rows = db.tasks.filter((t) => ids.has(t.return_id))
  if (q.return_id) rows = rows.filter((t) => t.return_id === Number(q.return_id))
  const statuses = [].concat(q.status || [])
  if (statuses.length) rows = rows.filter((t) => statuses.includes(t.status))
  if (q.owner_side) rows = rows.filter((t) => t.owner_side === q.owner_side)
  if (q.mine === 'true') rows = rows.filter((t) => t.owner_id === currentUserId())
  if (q.category) rows = rows.filter((t) => t.category === q.category)
  if (q.overdue === 'true') {
    rows = rows.filter((t) => t.due_date && iso(t.due_date) < today() && t.status !== 'done')
  }
  if (q.q) {
    const n = String(q.q).toLowerCase()
    rows = rows.filter((t) => t.title?.toLowerCase().includes(n) || t.description?.toLowerCase().includes(n))
  }

  const mapped = rows.map((t) => S.taskRow(t))
  const rank = { critical: 0, high: 1, normal: 2, low: 3 }
  mapped.sort((a, b) =>
    (a.status === 'done') - (b.status === 'done') ||
    (b.is_blocking ? 1 : 0) - (a.is_blocking ? 1 : 0) ||
    (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9) ||
    String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')))

  return {
    items: mapped,
    total: mapped.length,
    // Counted over the whole matching set, not the page on screen — a summary
    // that only describes what you can already see is worth nothing.
    summary: {
      open: mapped.filter((r) => ['open', 'in_progress'].includes(r.status)).length,
      blocked: mapped.filter((r) => r.status === 'blocked').length,
      blocking: mapped.filter((r) => r.is_blocking && r.status !== 'done').length,
      overdue: mapped.filter((r) => r.overdue).length,
      waiting_on_client: mapped.filter((r) => r.owner_side === 'client' && r.status !== 'done').length,
      waiting_on_firm: mapped.filter((r) => r.owner_side === 'firm' && r.status !== 'done').length,
    },
  }
}

export function updateTask(taskId, body) {
  const t = get('task', Number(taskId))
  if (!t) throw new ApiError(404, 'Task not found')
  getVisibleReturn(t.return_id)
  if (body.status) t.status = body.status
  if (body.status === 'done') t.completed_at = now()
  if (body.owner_id !== undefined) t.owner_id = body.owner_id
  touchReturn(t.return_id)
  return S.taskRow(t)
}

// =============================================================== threads ====
export function listThreads(q = {}) {
  const ids = visibleReturnIds()
  let rows = db.threads.filter((t) => ids.has(t.return_id))
  if (q.return_id) rows = rows.filter((t) => t.return_id === Number(q.return_id))
  // Internal threads are firm-only, enforced here rather than hidden in the UI.
  if (!can('read_internal_notes')) rows = rows.filter((t) => t.visibility !== 'internal')
  if (q.status) rows = rows.filter((t) => t.status === q.status)
  if (q.side) rows = rows.filter((t) => t.next_action_side === q.side)
  if (q.q) {
    const n = String(q.q).toLowerCase()
    rows = rows.filter((t) => t.subject?.toLowerCase().includes(n))
  }
  const mapped = rows
    .map(S.threadRow)
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
  return {
    items: mapped,
    total: mapped.length,
    summary: {
      open: mapped.filter((t) => t.status !== 'resolved').length,
      awaiting_client: mapped.filter((t) => t.next_action_side === 'client' && t.status !== 'resolved').length,
      awaiting_firm: mapped.filter((t) => t.next_action_side === 'firm' && t.status !== 'resolved').length,
      internal: mapped.filter((t) => t.visibility === 'internal').length,
    },
  }
}

export function getThread(id) {
  const t = get('thread', Number(id))
  if (!t) throw new ApiError(404, 'Conversation not found')
  getVisibleReturn(t.return_id)
  if (t.visibility === 'internal' && !can('read_internal_notes')) {
    throw new ApiError(404, 'Conversation not found')
  }
  return S.threadDetail(t)
}

/**
 * A shared conversation has two sides, and each writes with its own
 * capability: the firm starts one, the taxpayer answers it. Requiring only the
 * firm's would leave a client able to read their conversation and not reply.
 *
 * Which conversation is a separate question, already settled by the row-level
 * check that runs first — so this is only about whether the person may write
 * at all.
 */
function requireSharedWrite() {
  if (can('message_client') || can('message_firm')) return
  require_('message_client')
}

export function createThread(body) {
  const ret = getVisibleReturn(body.return_id)
  const internal = body.visibility === 'internal'
  if (internal) require_('write_internal_notes')
  else requireSharedWrite()
  const t = {
    id: newId('thread'),
    return_id: ret.id,
    subject: body.subject,
    visibility: body.visibility || 'shared',
    topic: body.topic || null,
    status: 'awaiting_client',
    next_action_side: isFirm() ? 'client' : 'firm',
    next_action_user_id: null,
    document_id: body.document_id || null,
    field_id: body.field_id || null,
    created_at: now(),
    updated_at: now(),
  }
  db.threads.push(t)
  if (body.body) {
    db.messages.push({
      id: newId('message'),
      thread_id: t.id,
      author_id: currentUserId(),
      body: body.body,
      is_internal: internal,
      created_at: now(),
    })
  }
  reindex()
  return S.threadDetail(t)
}

export function postMessage(threadId, body) {
  const t = get('thread', Number(threadId))
  if (!t) throw new ApiError(404, 'Conversation not found')
  getVisibleReturn(t.return_id)
  const internal = t.visibility === 'internal' || body.is_internal
  if (internal) require_('write_internal_notes')
  else requireSharedWrite()

  db.messages.push({
    id: newId('message'),
    thread_id: t.id,
    author_id: currentUserId(),
    body: body.body,
    is_internal: Boolean(internal),
    created_at: now(),
  })
  t.next_action_side = isFirm() ? 'client' : 'firm'
  t.status = isFirm() ? 'awaiting_client' : 'awaiting_firm'
  t.updated_at = now()
  reindex()
  return S.threadDetail(t)
}

export function updateThread(threadId, body) {
  const t = get('thread', Number(threadId))
  if (!t) throw new ApiError(404, 'Conversation not found')
  getVisibleReturn(t.return_id)
  if (body.status) {
    t.status = body.status
    if (body.status === 'resolved') t.next_action_side = null
  }
  t.updated_at = now()
  return S.threadDetail(t)
}

// ========================================================= questionnaire ====
export function returnQuestionnaire(id) {
  const ret = getVisibleReturn(id)
  const rows = many('questionsByReturn', ret.id)
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map(S.questionRow)
  const sections = [...new Set(rows.map((q) => q.section))].map((name) => ({
    name,
    items: rows.filter((q) => q.section === name),
    answered: rows.filter((q) => q.section === name && q.status === 'answered').length,
    total: rows.filter((q) => q.section === name).length,
  }))
  return {
    items: rows,
    sections,
    total: rows.length,
    answered: rows.filter((q) => q.status === 'answered').length,
    can_answer: can('answer_questionnaire'),
    why_not: can('answer_questionnaire') ? null : CAPABILITY_REASONS.answer_questionnaire,
  }
}

export function answerQuestion(itemId, body) {
  // Only the taxpayer answers their own questions — the firm asks, it doesn't
  // decide. This check was missing once; it is not missing again.
  require_('answer_questionnaire')
  const q = get('question', Number(itemId))
  if (!q) throw new ApiError(404, 'Question not found')
  getVisibleReturn(q.return_id)
  q.answer = body.answer
  q.status = body.answer ? 'answered' : 'unanswered'
  q.answered_at = body.answer ? now() : null
  touchReturn(q.return_id)
  return S.questionRow(q)
}

// ==================================================================== AI ====
export function aiOutputs(q = {}) {
  const ids = visibleReturnIds()
  let rows = db.ai.filter((o) => ids.has(o.return_id))
  if (q.return_id) rows = rows.filter((o) => o.return_id === Number(q.return_id))
  if (q.status) rows = rows.filter((o) => o.status === q.status)
  if (q.severity) rows = rows.filter((o) => o.severity === q.severity)
  if (q.kind) rows = rows.filter((o) => o.kind === q.kind)

  const rank = { critical: 0, warning: 1, warn: 1, info: 2 }
  const mapped = rows
    .map((o) => S.aiOutputRow(o, { detail: true }))
    .sort((a, b) =>
      (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) ||
      (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9) ||
      String(b.created_at).localeCompare(String(a.created_at)))

  return {
    items: mapped,
    total: mapped.length,
    bands: meta.confidence_bands,
    summary: {
      pending: mapped.filter((o) => o.status === 'pending').length,
      accepted: mapped.filter((o) => o.status === 'accepted').length,
      rejected: mapped.filter((o) => o.status === 'rejected').length,
      corrected: mapped.filter((o) => o.status === 'corrected').length,
      flagged: mapped.filter((o) => o.status === 'flagged').length,
      critical: mapped.filter((o) => o.severity === 'critical' && o.status === 'pending').length,
      low_confidence: mapped.filter((o) => o.confidence != null && o.confidence < 0.85).length,
    },
  }
}

export function aiOutput(id) {
  const o = get('ai', Number(id))
  if (!o) throw new ApiError(404, 'Finding not found')
  getVisibleReturn(o.return_id)
  return S.aiOutputRow(o, { detail: true })
}

/**
 * The cross-return review queue: every figure the model is unsure about, worst
 * first. Not a list of findings — a list of decisions somebody has to make.
 */
export function aiQueue(q = {}) {
  const ids = visibleReturnIds()
  const rows = db.fields
    .filter((f) => ids.has(f.return_id) &&
      ['ai_suggested', 'needs_approval'].includes(f.state))
    .map((f) => {
      const ret = get('return', f.return_id)
      return {
        ...S.fieldRow(f),
        client_name: get('client', ret.client_id)?.name,
        tax_year: ret.tax_year,
      }
    })
    .sort((a, b) => (a.confidence ?? 1) - (b.confidence ?? 1))
    .slice(0, Number(q.limit) || 25)

  return {
    items: rows,
    pending_insights: db.ai.filter((o) => ids.has(o.return_id) && o.status === 'pending').length,
  }
}

function decideOutput(id, status, extra = {}) {
  const o = get('ai', Number(id))
  if (!o) throw new ApiError(404, 'Finding not found')
  getVisibleReturn(o.return_id)
  o.status = status
  o.reviewed_by_id = currentUserId()
  o.reviewed_at = now()
  Object.assign(o, extra)
  return S.aiOutputRow(o, { detail: true })
}

export function acceptOutput(id, body = {}) {
  require_('verify_value')
  const o = get('ai', Number(id))
  if (!o) throw new ApiError(404, 'Finding not found')
  // Accepting a finding settles the figure it is about, in the same breath.
  if (o.field_id) {
    const f = get('field', o.field_id)
    if (f && f.state !== 'locked') {
      f.state = 'verified'
      f.verified_by_id = currentUserId()
      f.verified_at = now()
      f.confidence = null
      record(f, 'reviewer_verified', f.value, f.value, { note: `Accepted: ${o.title}` })
      touchReturn(f.return_id)
    }
  }
  return decideOutput(id, 'accepted', { correction_reason: body.note || null })
}

export function rejectOutput(id, body = {}) {
  require_('verify_value')
  return decideOutput(id, 'rejected', { correction_reason: body.note || null })
}

export function correctOutput(id, body = {}) {
  require_('edit_working_value')
  const o = get('ai', Number(id))
  if (!o) throw new ApiError(404, 'Finding not found')
  if (o.field_id && body.value != null) {
    const f = get('field', o.field_id)
    if (f) {
      const before = f.value
      f.prior_value = before
      f.value = Number(body.value)
      f.state = 'editable'
      f.confidence = null
      f.origin = 'manual'
      record(f, 'preparer_edit', before, f.value, { note: body.note || `Corrected: ${o.title}` })
      touchReturn(f.return_id)
    }
  }
  return decideOutput(id, 'corrected', { correction_reason: body.note || null })
}

/** Not every finding needs a yes or a no. Parking one changes nothing. */
export function flagOutput(id, body = {}) {
  require_('verify_value')
  return decideOutput(id, 'flagged', { correction_reason: body.note || null })
}

export function requestClarification(id, body = {}) {
  require_('message_client')
  const o = get('ai', Number(id))
  if (!o) throw new ApiError(404, 'Finding not found')
  const ret = getVisibleReturn(o.return_id)
  const t = {
    id: newId('thread'),
    return_id: ret.id,
    subject: body.subject || `About: ${o.title}`,
    visibility: 'shared',
    topic: 'ai_query',
    status: 'awaiting_client',
    next_action_side: 'client',
    next_action_user_id: null,
    document_id: many('citationsByOutput', o.id)[0]?.document_id || null,
    field_id: o.field_id,
    created_at: now(),
    updated_at: now(),
  }
  db.threads.push(t)
  db.messages.push({
    id: newId('message'),
    thread_id: t.id,
    author_id: currentUserId(),
    body: body.body || o.recommended_action,
    is_internal: false,
    created_at: now(),
  })
  reindex()
  return { output: decideOutput(id, 'clarifying'), thread: S.threadDetail(t) }
}

export function reextract(documentId) {
  require_('view_ai_internals')
  const d = get('document', Number(documentId))
  if (!d) throw new ApiError(404, 'Document not found')
  getVisibleReturn(d.return_id)
  // Deterministic, so the demo behaves the same every time it is shown.
  const bump = ((d.id * 37) % 11) / 100
  d.ocr_status = 'complete'
  d.ocr_confidence = Math.min(0.99, Math.round((0.86 + bump) * 1000) / 1000)
  return {
    document: S.documentRow(d),
    simulated: true,
    note: 'No OCR ran. This is a deterministic stub returning the shape a real extractor would.',
  }
}

// ================================================================ search ====
export function search(q = {}) {
  const term = String(q.q || '').trim().toLowerCase()
  if (term.length < 2) return { returns: [], documents: [], fields: [], threads: [], tasks: [], total: 0 }
  const ids = visibleReturnIds()

  const returns = visibleReturns()
    .filter((r) => get('client', r.client_id)?.name?.toLowerCase().includes(term))
    .slice(0, 8).map((r) => S.returnRow(r))
  const documents = db.documents
    .filter((d) => ids.has(d.return_id) &&
      (!isFirm() ? d.is_client_visible !== false : true) &&
      (d.name?.toLowerCase().includes(term) || d.issuer?.toLowerCase().includes(term) ||
       d.doc_type?.toLowerCase().includes(term)))
    .slice(0, 10).map(S.documentRow)
  const fields = db.fields
    .filter((f) => ids.has(f.return_id) &&
      (f.label?.toLowerCase().includes(term) || String(f.line_ref).toLowerCase() === term))
    .slice(0, 10).map((f) => {
      const ret = get('return', f.return_id)
      return { ...S.fieldRow(f), client: get('client', ret.client_id)?.name }
    })
  const threads = db.threads
    .filter((t) => ids.has(t.return_id) &&
      (t.visibility !== 'internal' || can('read_internal_notes')) &&
      t.subject?.toLowerCase().includes(term))
    .slice(0, 8).map(S.threadRow)
  const tasks = db.tasks
    .filter((t) => ids.has(t.return_id) && t.title?.toLowerCase().includes(term))
    .slice(0, 8).map((t) => S.taskRow(t))

  const groups = [
    { type: 'return', label: 'Returns', items: returns },
    { type: 'document', label: 'Documents', items: documents },
    { type: 'field', label: 'Figures on a return', items: fields },
    { type: 'thread', label: 'Conversations', items: threads },
    { type: 'task', label: 'Tasks', items: tasks },
  ].filter((g) => g.items.length)

  return {
    query: String(q.q || ''),
    groups,
    total: groups.reduce((n, g) => n + g.items.length, 0),
  }
}

/** What else touches this object — the connected-objects rail (challenge 04). */
export function context(objectType, objectId) {
  const id = Number(objectId)
  const related = []
  const push = (type, itemId, title, subtitle, link) =>
    related.push({ type, id: itemId, title, subtitle, deep_link: link })

  const wrap = (ret, object) => ({
    object,
    related,
    counts: countBy(related, (r) => r.type),
    // The rail always says which return you are inside, so a deep link never
    // leaves you wondering whose figures you are looking at.
    return: {
      id: ret.id,
      client_name: get('client', ret.client_id)?.name,
      tax_year: ret.tax_year,
      stage: S.stageView(ret.stage),
      deep_link: `/returns/${ret.id}`,
    },
  })

  if (objectType === 'document') {
    const d = get('document', id)
    if (!d) throw new ApiError(404, 'Not found')
    const ret = getVisibleReturn(d.return_id)
    many('sourcesByDoc', d.id).forEach((s) => {
      const f = get('field', s.field_id)
      if (f) push('field', f.id, `${f.form} ${f.line_ref} — ${f.label}`, `page ${s.page_number}`,
        `/returns/${d.return_id}/review?field=${f.id}`)
    })
    db.threads.filter((t) => t.document_id === d.id &&
      (t.visibility !== 'internal' || can('read_internal_notes')))
      .forEach((t) => push('thread', t.id, t.subject, null, `/returns/${d.return_id}/messages?thread=${t.id}`))
    db.tasks.filter((t) => t.document_id === d.id)
      .forEach((t) => push('task', t.id, t.title, t.status, `/returns/${d.return_id}/tasks?task=${t.id}`))
    return wrap(ret, { type: 'document', title: d.name })
  }

  if (objectType === 'field') {
    const f = get('field', id)
    if (!f) throw new ApiError(404, 'Not found')
    const ret = getVisibleReturn(f.return_id)
    many('sourcesByField', f.id).forEach((s) => {
      const d = get('document', s.document_id)
      if (d) push('document', d.id, d.name, `page ${s.page_number}`,
        `/returns/${f.return_id}/documents/${d.id}?page=${s.page_number}&highlight=${s.id}&field=${f.id}`)
    })
    db.threads.filter((t) => t.field_id === f.id &&
      (t.visibility !== 'internal' || can('read_internal_notes')))
      .forEach((t) => push('thread', t.id, t.subject, null, `/returns/${f.return_id}/messages?thread=${t.id}`))
    db.ai.filter((o) => o.field_id === f.id && can('view_ai_internals'))
      .forEach((o) => push('ai', o.id, o.title, o.severity, `/returns/${f.return_id}/ai?insight=${o.id}`))
    return wrap(ret, { type: 'field', title: `${f.form} ${f.line_ref} — ${f.label}` })
  }

  if (objectType === 'return') {
    const ret = getVisibleReturn(id)
    return wrap(ret, { type: 'return', title: get('client', ret.client_id)?.name })
  }

  throw new ApiError(404, 'Unknown object type')
}

// ============================================================ onboarding ====
export function onboarding() {
  const u = requireUser()
  const steps = many('onboardingByUser', u.id)
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((s) => ({
      id: s.id, key: s.key, title: s.title, description: s.description,
      status: s.status, sort_order: s.sort_order,
      cta_label: s.cta_label, cta_route: s.cta_route,
      // Each step carries its own estimate — the screen prints "3 min" beside
      // it, and without this it printed a bare "min".
      minutes: s.minutes,
    }))
  const completed = steps.filter((s) => s.status === 'done').length
  const next = steps.find((s) => s.status !== 'done') || null
  return {
    steps,
    total: steps.length,
    completed,
    is_complete: steps.length > 0 && completed === steps.length,
    next_step: next,
    // Summed from the steps actually left, not guessed. "About 13 minutes" is
    // a commitment someone can weigh; a made-up number is just noise.
    estimated_minutes_left: steps
      .filter((s) => s.status !== 'done')
      .reduce((n, s) => n + (s.minutes || 0), 0),
  }
}

export function updateOnboardingStep(stepId, body) {
  const s = db.onboarding.find((x) => x.id === Number(stepId) && x.user_id === currentUserId())
  if (!s) throw new ApiError(404, 'Step not found')
  if (body.status) s.status = body.status
  const u = requireUser()
  const all = many('onboardingByUser', u.id)
  u.has_completed_onboarding = all.length > 0 && all.every((x) => x.status === 'done')
  return onboarding()
}

export function resetOnboarding() {
  const u = requireUser()
  many('onboardingByUser', u.id).forEach((s) => { s.status = 'todo' })
  u.has_completed_onboarding = false
  return onboarding()
}

// ================================================================== meta ====
export const metaStages = () => STAGES.map((s) => S.stageView(s.key))
export const metaRoles = () => Object.values(ROLES)
export const metaFieldStates = () => meta.field_states
export const metaDocStatuses = () => meta.doc_statuses
export const metaTaskStatuses = () => meta.task_statuses
export const metaConfidenceBands = () => meta.confidence_bands
export const metaCapabilities = () => meta.capabilities

/**
 * The full role × capability grid, in-product, so permissions are something a
 * person can look up rather than discover by being blocked.
 */
export function permissionMatrix() {
  const capabilities = Object.keys(meta.capabilities)
  return {
    capabilities: capabilities.map((c) => ({
      key: c,
      label: meta.capabilities[c],
      reason: meta.capability_reasons[c] || null,
    })),
    roles: Object.entries(ROLES).map(([key, m]) => ({
      key,
      label: m.label,
      side: m.side,
      summary: m.summary,
      scope: meta.scope_description[meta.role_scope[key]],
      grants: Object.fromEntries(capabilities.map((c) => [c, m.can.includes(c)])),
    })),
  }
}
