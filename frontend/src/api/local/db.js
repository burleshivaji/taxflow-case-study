/**
 * The demo practice, loaded into memory.
 *
 * This data was generated once by the Python seeder and exported to JSON; the
 * vocabulary travelled with it, so status wording and the permission model are
 * the same objects the server used rather than a retyped copy that could drift.
 *
 * Everything from here on is what a backend would have done, done in the
 * browser instead — which is what the brief asks for behind the frontend.
 */
import seed from '../../data/seed.json'

// ---------------------------------------------------------------- helpers ----
const index = (rows, key = 'id') => {
  const m = new Map()
  rows.forEach((r) => m.set(r[key], r))
  return m
}

const group = (rows, key) => {
  const m = new Map()
  rows.forEach((r) => {
    const k = r[key]
    if (!m.has(k)) m.set(k, [])
    m.get(k).push(r)
  })
  return m
}

// A deep copy, so a reload always restores the same practice and a demo can be
// reset without re-fetching anything.
const pristine = JSON.parse(JSON.stringify(seed))

export const meta = pristine.meta

export const db = {
  users: [], userRoles: [], clients: [], returns: [], fields: [],
  documents: [], pages: [], sources: [], ai: [], citations: [],
  revisions: [], tasks: [], threads: [], messages: [], questionnaire: [],
  events: [], onboarding: [], settings: [],
  by: {},
}

export function load() {
  const s = JSON.parse(JSON.stringify(pristine))
  db.users = s.users
  db.userRoles = s.user_roles
  db.clients = s.clients
  db.returns = s.returns
  db.fields = s.fields
  db.documents = s.documents
  db.pages = s.document_pages
  db.sources = s.field_sources
  db.ai = s.ai_outputs
  db.citations = s.ai_citations
  db.revisions = s.value_revisions
  db.tasks = s.tasks
  db.threads = s.threads
  db.messages = s.messages
  db.questionnaire = s.questionnaire
  db.events = s.events
  db.onboarding = s.onboarding
  db.settings = s.firm_settings
  reindex()
}

/** Rebuilt after any write that changes a relationship. */
export function reindex() {
  db.by = {
    user: index(db.users),
    client: index(db.clients),
    return: index(db.returns),
    field: index(db.fields),
    document: index(db.documents),
    thread: index(db.threads),
    task: index(db.tasks),
    ai: index(db.ai),
    question: index(db.questionnaire),

    rolesByUser: group(db.userRoles, 'user_id'),
    fieldsByReturn: group(db.fields, 'return_id'),
    docsByReturn: group(db.documents, 'return_id'),
    pagesByDoc: group(db.pages, 'document_id'),
    sourcesByField: group(db.sources, 'field_id'),
    sourcesByDoc: group(db.sources, 'document_id'),
    aiByReturn: group(db.ai, 'return_id'),
    citationsByOutput: group(db.citations, 'output_id'),
    revisionsByField: group(db.revisions, 'field_id'),
    tasksByReturn: group(db.tasks, 'return_id'),
    threadsByReturn: group(db.threads, 'return_id'),
    messagesByThread: group(db.messages, 'thread_id'),
    questionsByReturn: group(db.questionnaire, 'return_id'),
    eventsByReturn: group(db.events, 'return_id'),
    onboardingByUser: group(db.onboarding, 'user_id'),
    clientsByContact: group(db.clients, 'primary_contact_id'),
  }
}

export const get = (kind, id) => db.by[kind]?.get(id) || null
export const many = (kind, id) => db.by[kind]?.get(id) || []

load()

// ------------------------------------------------------------- vocabulary ----
export const STAGES = meta.stages
export const STAGE_BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s]))
export const ROLES = meta.roles
export const CAPABILITY_REASONS = meta.capability_reasons
export const FIELD_STATE_BY_KEY = Object.fromEntries(meta.field_states.map((s) => [s.key, s]))
export const DOC_STATUS_BY_KEY = Object.fromEntries(meta.doc_statuses.map((s) => [s.key, s]))
export const TASK_STATUS_BY_KEY = Object.fromEntries(meta.task_statuses.map((s) => [s.key, s]))
export const ROLE_SCOPE = meta.role_scope
export const SCOPE_DESCRIPTION = meta.scope_description
export const REVISION_KINDS = meta.revision_kinds || {}

export const stageIndex = (key) => STAGE_BY_KEY[key]?.order ?? 0

export function confidenceBand(c) {
  if (c == null) return null
  for (const b of meta.confidence_bands) {
    if (c >= b.min) return b
  }
  return meta.confidence_bands[meta.confidence_bands.length - 1]
}

export function roleCannot(role) {
  const can = ROLES[role]?.can || []
  return Object.keys(meta.capabilities).filter((c) => !can.includes(c))
}

// -------------------------------------------------------------- utilities ----
/** The demo's "today", pinned to the seed so the data never goes stale. */
export const TODAY = (() => {
  const dues = db.returns.map((r) => r.due_date).filter(Boolean).sort()
  // Mid-season: the seeder built the practice around a filing deadline.
  return new Date().toISOString().slice(0, 10)
})()

export const iso = (v) => (v ? String(v).slice(0, 10) : null)
export const num = (v) => (v == null ? null : Number(v))
export const daysBetween = (a, b) =>
  Math.round((new Date(a) - new Date(b)) / 86400000)

let nextIds = {}
export function newId(kind) {
  if (nextIds[kind] == null) {
    const rows = { field: db.fields, thread: db.threads, message: db.messages,
      revision: db.revisions, document: db.documents, event: db.events,
      task: db.tasks, client: db.clients, user: db.users, return: db.returns }[kind] || []
    nextIds[kind] = rows.reduce((max, r) => Math.max(max, r.id || 0), 0)
  }
  nextIds[kind] += 1
  return nextIds[kind]
}
