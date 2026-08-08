/**
 * View-model assembly — the port of `serializers.py`.
 *
 * Kept apart from the endpoints so "what a client may see" is decided in one
 * readable place. Several of these take the viewer into account and redact
 * accordingly: internal notes, staff-only stage wording, and AI internals.
 */
import {
  CAPABILITY_REASONS, DOC_STATUS_BY_KEY, FIELD_STATE_BY_KEY, REVISION_KINDS,
  ROLES, ROLE_SCOPE, SCOPE_DESCRIPTION, STAGES, STAGE_BY_KEY, TASK_STATUS_BY_KEY,
  confidenceBand, db, get, iso, many, num, roleCannot, stageIndex,
} from './db'
import { can, currentRole, isFirm, rolesOf } from './session'
import { scoreReturn } from './priority'

const today = () => new Date().toISOString().slice(0, 10)

export function userBrief(u) {
  if (!u) return null
  return {
    id: u.id,
    name: u.full_name,
    email: u.email,
    title: u.title,
    initials: (u.full_name || '')
      .split(' ').slice(0, 2).map((p) => p[0]).join('').toUpperCase(),
    hue: u.avatar_hue,
  }
}

export function userFull(u, activeRole) {
  const roles = rolesOf(u.id).map((r) => ({
    key: r.role,
    label: ROLES[r.role]?.label || r.role,
    side: ROLES[r.role]?.side || 'client',
    scope: r.scope_label,
    is_default: r.is_default,
  }))
  const m = ROLES[activeRole] || {}
  return {
    ...userBrief(u),
    roles,
    active_role: activeRole,
    active_role_label: m.label || activeRole,
    side: m.side || 'client',
    home: m.home || '/home',
    capabilities: m.can || [],
    restrictions: roleCannot(activeRole),
    scope: ROLE_SCOPE[activeRole],
    scope_description: SCOPE_DESCRIPTION[ROLE_SCOPE[activeRole] || 'own'],
    summary: m.summary,
    has_completed_onboarding: u.has_completed_onboarding,
  }
}

// ------------------------------------------------------------------ status ----
export function stageView(stageKey) {
  const m = STAGE_BY_KEY[stageKey] || STAGES[0]
  const firm = isFirm()
  return {
    key: m.key,
    order: m.order,
    total: STAGES.length,
    // Same underlying stage, audience-appropriate wording — from one table.
    label: firm ? m.staff_label : m.client_label,
    staff_label: m.staff_label,
    client_label: m.client_label,
    meaning: firm ? m.meaning : (m.client_meaning || m.meaning),
    owner_side: m.owner_side,
    next_action: m.next_action,
    progress_pct: Math.round((m.order / STAGES.length) * 100),
  }
}

// ----------------------------------------------------------------- returns ----
export function gatherSignals(ret) {
  const t = today()
  const tasks = many('tasksByReturn', ret.id)
    .filter((x) => ['open', 'in_progress', 'blocked'].includes(x.status))
  let oldest = 0
  tasks.forEach((x) => {
    if (x.owner_side === 'client' && x.created_at) {
      const age = Math.round((new Date(t) - new Date(iso(x.created_at))) / 86400000)
      if (age > oldest) oldest = age
    }
  })
  const fields = many('fieldsByReturn', ret.id)
  const lowConf = fields.filter(
    (f) => f.state === 'ai_suggested' && f.confidence != null && f.confidence < 0.85,
  ).length
  const threads = many('threadsByReturn', ret.id).filter((x) => x.status !== 'resolved').length
  const client = get('client', ret.client_id)

  return {
    stage: ret.stage,
    due_date: ret.due_date,
    blocking_tasks: tasks.filter((x) => x.is_blocking).length,
    open_firm_tasks: tasks.filter((x) => x.owner_side === 'firm').length,
    open_client_tasks: tasks.filter((x) => x.owner_side === 'client').length,
    oldest_client_item_days: oldest,
    low_confidence_ai: lowConf,
    unresolved_threads: threads,
    complexity: ret.complexity,
    segment: client?.segment || 'standard',
  }
}

export function returnRow(ret, { withPriority = true } = {}) {
  const client = get('client', ret.client_id)
  const sig = withPriority ? gatherSignals(ret) : null
  const prio = sig ? scoreReturn(sig, currentRole()) : null

  const row = {
    id: ret.id,
    client: {
      id: client.id,
      name: client.name,
      kind: client.kind,
      entity_type: client.entity_type,
      segment: client.segment,
      state: client.state,
    },
    tax_year: ret.tax_year,
    form_type: ret.form_type,
    stage: stageView(ret.stage),
    blocked_reason: ret.blocked_reason,
    due_date: iso(ret.due_date),
    filed_at: iso(ret.filed_at),
    extension_filed: ret.extension_filed,
    complexity: ret.complexity,
    refund_amount: num(ret.refund_amount),
    balance_due: num(ret.balance_due),
    agi: num(ret.agi),
    preparer: userBrief(get('user', ret.preparer_id)),
    reviewer: userBrief(get('user', ret.reviewer_id)),
    updated_at: iso(ret.updated_at),
    deep_link: `/returns/${ret.id}`,
  }

  if (prio) {
    row.priority = {
      score: prio.score,
      band: prio.band,
      band_label: prio.band_label,
      reasons: prio.reasons,
      next_action: prio.next_action,
      owner_side: prio.owner_side,
    }
    row.counts = {
      blocking: sig.blocking_tasks,
      open_client_items: sig.open_client_tasks,
      open_firm_items: sig.open_firm_tasks,
      low_confidence_ai: sig.low_confidence_ai,
      open_threads: sig.unresolved_threads,
    }
  }
  // Clients never see internal staffing.
  if (!isFirm()) delete row.reviewer
  return row
}

export function returnDetail(ret) {
  const base = returnRow(ret)
  const fields = many('fieldsByReturn', ret.id)
  const questions = many('questionsByReturn', ret.id)
  const verified = fields.filter((f) => f.state === 'verified').length

  base.stats = {
    documents: many('docsByReturn', ret.id).length,
    fields_total: fields.length,
    fields_verified: verified,
    verified_pct: fields.length ? Math.round((verified / fields.length) * 100) : 0,
    ai_pending: many('aiByReturn', ret.id).filter((o) => o.status === 'pending').length,
    questionnaire_total: questions.length,
    questionnaire_answered: questions.filter((q) => q.status === 'answered').length,
  }
  const here = stageIndex(ret.stage)
  base.stage_track = STAGES.map((s) => ({
    ...stageView(s.key),
    state: s.order < here ? 'done' : s.key === ret.stage ? 'current' : 'upcoming',
  }))
  if (isFirm()) base.fee_estimate = num(ret.fee_estimate)
  return base
}

export const eventRow = (e) => ({
  id: e.id,
  stage: e.stage,
  kind: e.kind,
  title: e.title,
  detail: e.detail,
  actor: e.actor_label,
  visibility: e.visibility,
  created_at: iso(e.created_at),
})

// --------------------------------------------------------------- documents ----
const AWAITING = ['ai_suggested', 'needs_approval', 'disputed']

/**
 * A document is checked when every return line traced to it has been settled.
 * Not stored — storing it separately lets a document and its own figures
 * disagree about whether they've been looked at.
 */
export function documentStatus(d) {
  if (d.superseded_by_id) return 'replaced'
  if (d.ocr_status === 'processing') return 'reading'
  if (['needs_review', 'failed'].includes(d.ocr_status)) return 'unreadable'

  const srcs = many('sourcesByDoc', d.id)
  const fieldIds = new Set(srcs.map((s) => s.field_id))
  const fed = db.fields.filter((f) => fieldIds.has(f.id))
  if (fed.length === 0) return 'nothing_extracted'
  return fed.some((f) => AWAITING.includes(f.state)) ? 'needs_checking' : 'checked'
}

export function documentRow(d) {
  const key = documentStatus(d)
  const st = DOC_STATUS_BY_KEY[key] || DOC_STATUS_BY_KEY.needs_checking
  const row = {
    status: key,
    status_label: st.label,
    status_meaning: st.meaning,
    status_tone: st.tone,
    id: d.id,
    return_id: d.return_id,
    name: d.name,
    doc_type: d.doc_type,
    issuer: d.issuer,
    tax_year: d.tax_year,
    page_count: d.page_count,
    size_kb: d.size_kb,
    source: d.source,
    uploaded_at: iso(d.uploaded_at),
    uploaded_by: userBrief(get('user', d.uploaded_by_id)),
    ocr_status: d.ocr_status,
    tags: d.tags || [],
    superseded_by_id: d.superseded_by_id,
    deep_link: `/returns/${d.return_id}/documents/${d.id}`,
  }
  // Extraction confidence is model output — tax staff see it, clients and the
  // administrator don't.
  if (can('view_ai_internals')) {
    row.ocr_confidence = d.ocr_confidence
    row.confidence_band = confidenceBand(d.ocr_confidence)
  }
  return row
}

export function documentDetail(d) {
  return {
    ...documentRow(d),
    pages: many('pagesByDoc', d.id)
      .slice()
      .sort((a, b) => a.page_number - b.page_number)
      .map((p) => ({ page_number: p.page_number, ocr_text: p.ocr_text, layout: p.layout })),
  }
}

// ---------------------------------------------------- fields & traceability ----
export function fieldRow(f) {
  const stateMeta = FIELD_STATE_BY_KEY[f.state] || FIELD_STATE_BY_KEY.editable
  const editable = stateMeta.editable && can('edit_working_value')

  // Order matters: a locked field says "locked", not "wrong role".
  let lockedReason = f.locked_reason
  if (f.state === 'locked') {
    const who = get('user', f.locked_by_id)?.full_name || 'a reviewer'
    lockedReason = f.locked_reason || `Locked after approval by ${who}.`
  } else if (stateMeta.editable && !can('edit_working_value')) {
    lockedReason = CAPABILITY_REASONS.edit_working_value
  }

  const showInternals = can('view_ai_internals')
  const awaiting = AWAITING.includes(f.state)
  const openToAction = !['locked', 'calculated'].includes(f.state)

  return {
    // Resolved here so the UI never re-implements the rules. Offering "Verify"
    // on something already verified makes an interface feel like it isn't
    // listening.
    actions: {
      edit: editable,
      verify: can('verify_value') && openToAction && f.state !== 'verified',
      lock: can('lock_value') && f.state === 'verified',
      reopen: can('reopen_value') && f.state === 'locked',
    },
    confirmed_by: userBrief(get('user', f.confirmed_by_id)),
    confirmed_at: iso(f.confirmed_at),
    dispute_note: f.dispute_note,
    locked_at: iso(f.locked_at),
    id: f.id,
    return_id: f.return_id,
    form: f.form,
    schedule: f.schedule,
    section: f.section,
    line_ref: f.line_ref,
    label: f.label,
    value: num(f.value),
    display_value: f.display_value,
    origin: f.origin,
    state: f.state,
    state_label: stateMeta.label,
    state_tone: stateMeta.tone,
    state_meaning: stateMeta.meaning,
    editable,
    locked_reason: lockedReason,
    // Once a person has verified the value their judgement supersedes the
    // model's. "74%, verify manually" beside "verified by Tom" is a
    // contradiction, not extra information.
    confidence: showInternals && awaiting ? f.confidence : null,
    confidence_band:
      showInternals && awaiting && f.confidence != null ? confidenceBand(f.confidence) : null,
    calc_formula: f.calc_formula,
    calc_inputs: f.calc_inputs,
    verified_by: userBrief(get('user', f.verified_by_id)),
    verified_at: iso(f.verified_at),
    prior_value: num(f.prior_value),
    source_count: many('sourcesByField', f.id).length,
    sort_order: f.sort_order,
    deep_link: `/returns/${f.return_id}/review?field=${f.id}`,
  }
}

/** Value → contributions → documents → pages → regions → the transform. */
export function fieldTrace(f) {
  const contributions = many('sourcesByField', f.id).map((s) => {
    const d = get('document', s.document_id)
    return {
      id: s.id,
      document: {
        id: d.id, name: d.name, doc_type: d.doc_type,
        issuer: d.issuer, page_count: d.page_count,
      },
      page_number: s.page_number,
      bbox: { x: s.bbox_x, y: s.bbox_y, w: s.bbox_w, h: s.bbox_h },
      extracted_label: s.extracted_label,
      extracted_raw_value: s.extracted_raw_value,
      contribution: num(s.contribution),
      transformation: s.transformation,
      confidence: s.confidence,
      confidence_band: confidenceBand(s.confidence),
      deep_link: `/returns/${f.return_id}/documents/${d.id}?page=${s.page_number}&highlight=${s.id}`,
    }
  })
  const total = contributions.reduce((sum, c) => sum + (c.contribution || 0), 0)
  const reconciles = contributions.length
    ? Math.abs(total - (num(f.value) || 0)) < 0.01
    : null

  return {
    field: fieldRow(f),
    contributions,
    contribution_total: Math.round(total * 100) / 100,
    reconciles,
    chain: [
      { step: 'Source document', detail: `${contributions.length} document(s) contributed` },
      {
        step: 'Extraction',
        detail: `Read by ${f.origin === 'ai_extracted' ? 'TaxLens-Sim v0.4' : 'a preparer'}`,
      },
      {
        step: 'Transformation',
        detail: f.calc_formula || (contributions[0]?.transformation ?? 'Direct carry-over'),
      },
      { step: 'Return line', detail: `${f.form} ${f.line_ref} — ${f.label}` },
    ],
  }
}

export const revisionRow = (r) => ({
  id: r.id,
  kind: r.kind,
  kind_label: REVISION_KINDS[r.kind] || r.kind,
  previous_value: num(r.previous_value),
  new_value: num(r.new_value),
  reason: r.reason,
  note: r.note,
  status: r.status,
  actor: userBrief(get('user', r.actor_id)),
  actor_role: ROLES[r.actor_role]?.label || r.actor_role,
  resolved_by: userBrief(get('user', r.resolved_by_id)),
  resolution_note: r.resolution_note,
  document_id: r.document_id,
  created_at: iso(r.created_at),
  resolved_at: iso(r.resolved_at),
})

// ------------------------------------------------------------------- tasks ----
export function taskRow(t, ret) {
  const t0 = today()
  const overdue = Boolean(t.due_date && iso(t.due_date) < t0 && t.status !== 'done')
  const st = TASK_STATUS_BY_KEY[t.status] || TASK_STATUS_BY_KEY.open
  const r = ret || get('return', t.return_id)
  const client = r ? get('client', r.client_id) : null
  return {
    id: t.id,
    return_id: t.return_id,
    title: t.title,
    description: t.description,
    category: t.category,
    owner: userBrief(get('user', t.owner_id)),
    owner_side: t.owner_side,
    status: t.status,
    status_label: st.label,
    status_meaning: st.meaning,
    status_tone: st.tone,
    priority: t.priority,
    is_blocking: t.is_blocking,
    due_date: iso(t.due_date),
    days_left: t.due_date ? Math.round((new Date(iso(t.due_date)) - new Date(t0)) / 86400000) : null,
    overdue,
    document_id: t.document_id,
    field_id: t.field_id,
    created_at: iso(t.created_at),
    client: client ? { id: client.id, name: client.name } : null,
    deep_link: `/returns/${t.return_id}/tasks?task=${t.id}`,
  }
}

// ----------------------------------------------------------------- threads ----
const messagesOf = (threadId) =>
  many('messagesByThread', threadId)
    .slice()
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))

export function threadRow(t) {
  const all = messagesOf(t.id)
  // A client must never be shown an internal note, or a count that implies one.
  const visible = can('read_internal_notes')
    ? all
    : all.filter((m) => m.visibility !== 'internal' && !m.is_internal)
  const last = visible[visible.length - 1]
  return {
    id: t.id,
    return_id: t.return_id,
    subject: t.subject,
    visibility: t.visibility,
    topic: t.topic,
    status: t.status,
    next_action_side: t.next_action_side,
    next_action_user: userBrief(get('user', t.next_action_user_id)),
    document_id: t.document_id,
    field_id: t.field_id,
    message_count: visible.length,
    internal_note_count: can('read_internal_notes')
      ? all.filter((m) => m.visibility === 'internal' || m.is_internal).length
      : 0,
    last_message_at: last ? iso(last.created_at) : null,
    last_message_preview: last ? String(last.body).slice(0, 140) : null,
    created_at: iso(t.created_at),
    updated_at: iso(t.updated_at),
    deep_link: `/returns/${t.return_id}/messages?thread=${t.id}`,
  }
}

export function threadDetail(t) {
  const base = threadRow(t)
  const all = messagesOf(t.id)
  base.messages = (can('read_internal_notes')
    ? all
    : all.filter((m) => m.visibility !== 'internal' && !m.is_internal)
  ).map((m) => ({
    id: m.id,
    thread_id: m.thread_id,
    body: m.body,
    author: userBrief(get('user', m.author_id)),
    visibility: m.visibility || (m.is_internal ? 'internal' : 'shared'),
    is_system: Boolean(m.is_system),
    created_at: iso(m.created_at),
  }))
  if (t.document_id) {
    const d = get('document', t.document_id)
    base.document = d ? documentRow(d) : null
  }
  if (t.field_id) {
    const f = get('field', t.field_id)
    base.field = f ? fieldRow(f) : null
  }
  return base
}

// ---------------------------------------------------------------------- AI ----
export function aiOutputRow(o, { detail = false } = {}) {
  const showInternals = can('view_ai_internals')
  const row = {
    id: o.id,
    return_id: o.return_id,
    field_id: o.field_id,
    kind: o.kind,
    title: o.title,
    summary: o.summary,
    what_it_did: o.what_it_did,
    uncertainty: o.uncertainty,
    recommended_action: o.recommended_action,
    confidence: o.confidence,
    confidence_band: confidenceBand(o.confidence),
    severity: o.severity,
    status: o.status,
    evidence_state: o.evidence_state,
    conflict_note: o.conflict_note,
    model_label: o.model_label,
    created_at: iso(o.created_at),
    deep_link: `/returns/${o.return_id}/ai?insight=${o.id}`,
  }
  if (detail) {
    row.rationale = o.rationale
    row.correction_reason = o.correction_reason
    row.reviewed_by = userBrief(get('user', o.reviewed_by_id))
    row.reviewed_at = iso(o.reviewed_at)
    row.citations = many('citationsByOutput', o.id).map((c) => {
      const d = c.document_id ? get('document', c.document_id) : null
      return {
        id: c.id,
        kind: c.kind,
        label: c.label,
        quote: c.quote,
        document_id: c.document_id,
        page_number: c.page_number,
        deep_link: d ? `/returns/${o.return_id}/documents/${d.id}?page=${c.page_number}` : null,
      }
    })
  }
  if (!showInternals) {
    // Conclusion and evidence, not the model plumbing. Covers clients and the
    // administrator alike.
    delete row.model_label
    delete row.confidence
    delete row.confidence_band
    delete row.rationale
  }
  const f = o.field_id ? get('field', o.field_id) : null
  if (f) row.field = fieldRow(f)
  const r = get('return', o.return_id)
  if (r) row.client = { id: r.client_id, name: get('client', r.client_id)?.name }
  return row
}

export function questionRow(q) {
  return {
    id: q.id,
    return_id: q.return_id,
    section: q.section,
    question: q.question,
    help_text: q.help_text,
    answer: q.answer,
    status: q.status,
    required: q.required,
    sort_order: q.sort_order,
    triggers: q.triggers,
    answered_at: iso(q.answered_at),
    // Only the taxpayer answers their own questions. Staff read them.
    can_answer: can('answer_questionnaire'),
    why_not: can('answer_questionnaire') ? null : CAPABILITY_REASONS.answer_questionnaire,
  }
}
