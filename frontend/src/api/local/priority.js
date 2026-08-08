/**
 * Work prioritisation — the port of `prioritization.py`.
 *
 * Real logic over the dataset, not a hardcoded ordering. The dashboard's whole
 * claim — "here is what to work on right now" — only holds if the ranking is
 * reproducible and explainable, so every score ships with the reasons that
 * produced it. The UI prints those verbatim; a preparer who disagrees can see
 * exactly which factor pushed a return up the list.
 */
import { ROLES, STAGES, STAGE_BY_KEY } from './db'

// Blunt and legible on purpose. Tuning these is a product decision, so they sit
// in one visible table rather than scattered through the code.
const W = {
  overdue_per_day: 6.0,
  overdue_cap: 40.0,
  due_soon: 28.0,          // <= 3 days
  due_this_week: 18.0,     // <= 7 days
  due_two_weeks: 10.0,     // <= 14 days
  blocking_task: 8.0,
  open_firm_task: 2.0,
  stale_client_item_per_week: 2.5,
  stale_cap: 10.0,
  awaiting_me: 12.0,
  review_ready_for_reviewer: 22.0,
  low_confidence_ai: 2.5,
  unresolved_thread: 2.5,
  complex_return: 5.0,
  premium_client: 3.0,
  filed_penalty: -60.0,
}

// Calibrated so the bands actually discriminate. If everything reads "Do this
// now", the ranking has told the reader nothing — a saturated scale is no scale.
const BANDS = [
  [72, 'critical', 'Do this now'],
  [52, 'high', 'Today'],
  [28, 'medium', 'This week'],
  [0, 'low', 'When you get to it'],
]

const STAGE_FILED = 'filed'
const STAGE_REVIEW = 'review'

const band = (score) => {
  for (const [min, key, label] of BANDS) if (score >= min) return [key, label]
  return ['low', 'When you get to it']
}

export function scoreReturn(sig, viewerRole, today = new Date().toISOString().slice(0, 10)) {
  const stageMeta = STAGE_BY_KEY[sig.stage] || STAGES[0]
  const viewerSide = ROLES[viewerRole]?.side || 'firm'

  let score = 0
  const reasons = []

  // --- deadline pressure ---------------------------------------------------
  if (sig.due_date && sig.stage !== STAGE_FILED) {
    const delta = Math.round((new Date(String(sig.due_date).slice(0, 10)) - new Date(today)) / 86400000)
    if (delta < 0) {
      score += Math.min(Math.abs(delta) * W.overdue_per_day, W.overdue_cap)
      reasons.push(`Overdue by ${Math.abs(delta)} day${Math.abs(delta) !== 1 ? 's' : ''}`)
    } else if (delta <= 3) {
      score += W.due_soon
      reasons.push(`Due in ${delta} day${delta !== 1 ? 's' : ''}`)
    } else if (delta <= 7) {
      score += W.due_this_week
      reasons.push(`Due in ${delta} days`)
    } else if (delta <= 14) {
      score += W.due_two_weeks
      reasons.push('Due within two weeks')
    }
  }

  // --- is the ball in my court? -------------------------------------------
  if (stageMeta.owner_side === viewerSide && sig.stage !== STAGE_FILED) {
    score += W.awaiting_me
    reasons.push(`Waiting on ${viewerSide === 'client' ? 'you' : 'the firm'}`)
  }
  if (viewerRole === 'reviewer' && sig.stage === STAGE_REVIEW) {
    score += W.review_ready_for_reviewer
    reasons.push('Sitting in your review queue')
  }

  // --- blockers ------------------------------------------------------------
  if (sig.blocking_tasks) {
    score += sig.blocking_tasks * W.blocking_task
    reasons.push(`${sig.blocking_tasks} blocking item${sig.blocking_tasks !== 1 ? 's' : ''}`)
  }
  if (sig.open_firm_tasks && viewerSide === 'firm') {
    score += sig.open_firm_tasks * W.open_firm_task
  }

  // --- ageing --------------------------------------------------------------
  if (sig.oldest_client_item_days > 7) {
    const weeks = Math.floor(sig.oldest_client_item_days / 7)
    score += Math.min(weeks * W.stale_client_item_per_week, W.stale_cap)
    reasons.push(`Client item unanswered for ${sig.oldest_client_item_days} days`)
  }

  // --- AI backlog ----------------------------------------------------------
  if (sig.low_confidence_ai && viewerSide === 'firm') {
    score += sig.low_confidence_ai * W.low_confidence_ai
    reasons.push(`${sig.low_confidence_ai} low-confidence value(s) need a human check`)
  }
  if (sig.unresolved_threads) score += sig.unresolved_threads * W.unresolved_thread

  // --- shape of the engagement --------------------------------------------
  if (sig.complexity === 'complex') {
    score += W.complex_return
    reasons.push('Complex return — allow extra time')
  }
  if (sig.segment === 'premium') score += W.premium_client

  let finalReasons = reasons
  if (sig.stage === STAGE_FILED) {
    score += W.filed_penalty
    finalReasons = ['Filed — no action needed']
  }

  score = Math.max(0, Math.min(100, Math.round(score * 10) / 10))
  const [key, label] = band(score)

  return {
    score,
    band: key,
    band_label: label,
    reasons: finalReasons.slice(0, 4),
    next_action: stageMeta.next_action,
    owner_side: stageMeta.owner_side,
  }
}

/** Stable ordering: score desc, then nearest due date, then id. */
export const sortKey = (a, b) =>
  (b.priority?.score ?? 0) - (a.priority?.score ?? 0) ||
  String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')) ||
  a.id - b.id
