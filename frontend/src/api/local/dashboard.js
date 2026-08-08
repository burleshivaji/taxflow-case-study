/**
 * The three dashboards — the port of `dashboard.py`.
 *
 * Same page, three different jobs. A preparer needs "what do I work on now"; a
 * reviewer needs the same plus their sign-off queue; the administrator needs to
 * know whether the firm is staffed and on time, and gets neither a figure to
 * change nor a model's reasoning to read.
 */
import { STAGES, db, get, iso, many, meta, stageIndex } from './db'
import { can, currentRole, currentUserId, isFirm, requireUser, visibleReturnIds, visibleReturns } from './session'
import * as S from './serialize'
import { sortKey } from './priority'

const today = () => new Date().toISOString().slice(0, 10)
const firstName = (u) => (u.full_name || '').split(' ')[0]

/**
 * What *this reader* should do about the return they've been pointed at, which
 * is not the same thing as what the return needs next. Telling a preparer
 * "Reviewer signs off" hands them a job they have no permission to do.
 */
function yourNextAction(focus) {
  const stage = focus.stage
  const priority = focus.priority || {}
  const counts = focus.counts || {}
  const stageAction = priority.next_action || ''

  let mine = null
  if (counts.low_confidence_ai && can('verify_value')) {
    const n = counts.low_confidence_ai
    mine = `Check ${n} value${n === 1 ? '' : 's'} the model wasn’t sure about`
  } else if (counts.blocking && can('edit_working_value')) {
    const n = counts.blocking
    mine = `Clear ${n} blocking item${n === 1 ? '' : 's'}`
  } else if (counts.open_threads && can('message_client')) {
    mine = 'Reply to the client'
  }

  if (priority.owner_side === 'client') {
    return { label: stageAction, is_yours: false, waiting_on: 'the client', instead: mine }
  }
  if (stage.key === 'review' && !can('sign_off_return')) {
    return {
      label: stageAction,
      is_yours: false,
      waiting_on: focus.reviewer?.name || 'the reviewer',
      instead: mine,
    }
  }
  return { label: stageAction, is_yours: true, waiting_on: null, instead: null }
}

export function dashboard() {
  const u = requireUser()
  const rets = visibleReturns()
  const rows = rets.map((r) => S.returnRow(r)).sort(sortKey)
  const ids = visibleReturnIds()

  if (!isFirm()) return clientDashboard(u, rows, ids)
  if (currentRole() === 'admin') return adminDashboard(u, rows, ids)
  return firmDashboard(u, rows, ids)
}

// --------------------------------------------------------------- the firm ----
function firmDashboard(u, rows, ids) {
  const t = today()
  const meId = currentUserId()

  const stageCounts = {}
  rows.forEach((r) => { stageCounts[r.stage.key] = (stageCounts[r.stage.key] || 0) + 1 })

  const focus = rows.length && rows[0].stage.key !== 'filed' ? rows[0] : null
  if (focus) focus.your_next_action = yourNextAction(focus)

  const tasks = db.tasks.filter((x) => ids.has(x.return_id) && x.status !== 'done')
  const myTasks = tasks.filter((x) => x.owner_id === meId)
  const overdueTasks = myTasks.filter((x) => x.due_date && iso(x.due_date) < t)

  const threads = db.threads
    .filter((x) => ids.has(x.return_id) && x.status !== 'resolved')
    .filter((x) => x.visibility !== 'internal' || can('read_internal_notes'))
  const awaitingFirm = threads.filter((x) => x.next_action_side === 'firm')

  const pendingAi = can('view_ai_internals')
    ? db.ai.filter((o) => ids.has(o.return_id) && o.status === 'pending').length
    : 0
  const criticalAi = can('view_ai_internals')
    ? db.ai.filter((o) => ids.has(o.return_id) && o.status === 'pending' && o.severity === 'critical').length
    : 0

  const cards = [
    {
      key: 'critical',
      label: 'Needs attention now',
      value: rows.filter((r) => r.priority?.band === 'critical').length,
      tone: 'critical',
      link: '/returns?band=critical',
      hint: 'Overdue, blocked, or due within three days',
    },
    {
      key: 'blocked',
      label: 'Waiting on the firm',
      value: rows.filter((r) => r.stage.owner_side === 'firm' && r.stage.key !== 'filed').length,
      tone: 'warn',
      link: '/returns',
      hint: 'The ball is in our court on these',
    },
    {
      key: 'review',
      label: 'In review queue',
      value: stageCounts.review || 0,
      tone: 'info',
      link: '/returns?stage=review',
      hint: 'Prepared and awaiting sign-off',
    },
  ]
  if (can('view_ai_internals')) {
    cards.push({
      key: 'ai',
      label: 'AI items to check',
      value: pendingAi,
      tone: 'ai',
      link: '/ai-queue',
      hint: `${criticalAi} flagged critical`,
    })
  }

  const reviewerQueue = currentRole() === 'reviewer'
    ? rows.filter((r) => r.stage.key === 'review').slice(0, 8)
    : []

  return {
    mode: 'firm',
    role: currentRole(),
    role_label: meta.roles[currentRole()]?.label,
    greeting_name: firstName(u),
    focus,
    cards,
    priority_queue: rows.slice(0, 12),
    reviewer_queue: reviewerQueue,
    stage_counts: STAGES.map((s) => ({ ...S.stageView(s.key), count: stageCounts[s.key] || 0 })),
    my_tasks: myTasks
      .slice()
      .sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')))
      .slice(0, 8)
      .map((x) => S.taskRow(x)),
    task_summary: {
      mine: myTasks.length,
      overdue: overdueTasks.length,
      blocking: tasks.filter((x) => x.is_blocking).length,
      waiting_on_client: tasks.filter((x) => x.owner_side === 'client').length,
    },
    messages_awaiting_reply: awaitingFirm.slice(0, 6).map(S.threadRow),
    counts: {
      returns: rows.length,
      ai_pending: pendingAi,
      open_threads: threads.length,
    },
  }
}

// ------------------------------------------------------ the administrator ----
function adminDashboard(u, rows, ids) {
  const t = today()

  const unassigned = rows.filter((r) => !r.preparer)
  const noReviewer = rows.filter(
    (r) => !r.reviewer && stageIndex(r.stage.key) >= stageIndex('review') && r.stage.key !== 'filed',
  )
  const overdue = rows.filter((r) => r.due_date && r.due_date < t && r.stage.key !== 'filed')
  const blocked = rows.filter((r) => r.blocked_reason)
  const dueThisWeek = rows.filter(
    (r) => r.due_date && r.due_date >= t && r.due_date <= addDays(t, 7) && r.stage.key !== 'filed',
  )
  const stale = blocked.slice(0, 10)

  const team = db.users
    .map((usr) => {
      const roles = (db.userRoles.filter((r) => r.user_id === usr.id) || []).map((r) => r.role)
      if (!roles.some((r) => ['preparer', 'seasonal', 'reviewer'].includes(r))) return null
      // A reviewer is never anyone's preparer, so counting only the preparer
      // slot showed Marcus carrying nothing while returns sat waiting on his
      // sign-off. Workload means work of either kind.
      const assigned = rows.filter(
        (r) => r.preparer?.id === usr.id || r.reviewer?.id === usr.id,
      )
      return {
        user: S.userBrief(usr),
        roles: roles.map((r) => meta.roles[r]?.label || r),
        is_active: usr.is_active !== false,
        assigned: assigned.length,
        overdue: assigned.filter((r) => r.due_date && r.due_date < t).length,
        due_this_week: assigned.filter((r) => r.due_date && r.due_date >= t && r.due_date <= addDays(t, 7)).length,
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.overdue - a.overdue || b.assigned - a.assigned)

  const stageCounts = {}
  rows.forEach((r) => { stageCounts[r.stage.key] = (stageCounts[r.stage.key] || 0) + 1 })

  const cards = [
    {
      key: 'unassigned', label: 'Returns without a preparer', value: unassigned.length,
      tone: unassigned.length ? 'critical' : 'neutral', link: '/admin', hint: 'Nobody is working these',
    },
    {
      key: 'no_reviewer', label: 'In review, no reviewer set', value: noReviewer.length,
      tone: noReviewer.length ? 'warn' : 'neutral', link: '/admin',
      hint: 'Can’t be signed off until assigned',
    },
    {
      key: 'overdue', label: 'Past their deadline', value: overdue.length,
      tone: overdue.length ? 'critical' : 'neutral', link: '/returns?band=critical',
      hint: `${dueThisWeek.length} more due this week`,
    },
    {
      key: 'blocked', label: 'Blocked on the client', value: blocked.length,
      tone: blocked.length ? 'warn' : 'neutral', link: '/returns?blocked=true',
      hint: 'Candidates for a reminder',
    },
  ]

  return {
    mode: 'admin',
    role: currentRole(),
    role_label: meta.roles[currentRole()]?.label,
    greeting_name: firstName(u),
    headline: {
      returns: rows.length,
      clients: new Set(rows.map((r) => r.client.id)).size,
      staff: team.length,
    },
    cards,
    needs_assignment: [...unassigned, ...noReviewer].slice(0, 10),
    overdue: overdue.slice(0, 10),
    chase_list: stale,
    team,
    stage_counts: STAGES.map((s) => ({ ...S.stageView(s.key), count: stageCounts[s.key] || 0 })),
  }
}

// ------------------------------------------------------------- the client ----
function clientDashboard(u, rows, ids) {
  const t = today()
  const primary = rows.find((r) => r.stage.key !== 'filed') || rows[0] || null

  const openTasks = db.tasks
    .filter((x) => ids.has(x.return_id) && x.owner_side === 'client' && x.status !== 'done')
    .slice()
    .sort((a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')))

  const threads = db.threads
    .filter((x) => ids.has(x.return_id) && x.visibility !== 'internal' && x.status !== 'resolved')

  const questions = db.questionnaire.filter((q) => ids.has(q.return_id))
  const qDone = questions.filter((q) => q.status === 'answered').length

  const docs = db.documents.filter((d) => ids.has(d.return_id) && d.is_client_visible !== false)

  const steps = many('onboardingByUser', u.id)
  const nextTask = openTasks[0]

  // One sentence saying what to do now. Everything else on the page is
  // secondary to this being right (challenge 03).
  let headline
  if (nextTask) {
    headline = {
      title: nextTask.title,
      detail: nextTask.description,
      cta_label: 'Take care of it',
      cta_route: `/returns/${nextTask.return_id}/tasks?task=${nextTask.id}`,
      due_date: iso(nextTask.due_date),
      kind: 'task',
    }
  } else if (primary && primary.stage.key === 'client_approval') {
    headline = {
      title: 'Your return is ready for approval',
      detail: 'Review the summary and approve it so we can file.',
      cta_label: 'Review and approve',
      cta_route: `/returns/${primary.id}`,
      kind: 'approval',
    }
  } else if (primary) {
    headline = {
      title: `We're on it — ${primary.stage.client_label.toLowerCase()}`,
      detail: primary.stage.meaning,
      cta_label: 'See your return',
      cta_route: `/returns/${primary.id}`,
      kind: 'status',
    }
  } else {
    headline = {
      title: 'Welcome to TaxFlow',
      detail: 'Your engagement is being set up. We’ll email you when it’s ready.',
      cta_label: 'Explore',
      cta_route: '/home',
      kind: 'empty',
    }
  }

  return {
    mode: 'client',
    role: currentRole(),
    role_label: meta.roles[currentRole()]?.label,
    greeting_name: firstName(u),
    headline,
    returns: rows,
    primary_return: primary,
    open_items: openTasks.map((x) => S.taskRow(x)),
    open_item_count: openTasks.length,
    messages: threads.slice(0, 5).map(S.threadRow),
    unread_messages: threads.filter((x) => x.next_action_side === 'client').length,
    questionnaire: { answered: qDone, total: questions.length },
    // A client has no cross-return document list in their sidebar, so their
    // home screen has to be the way back to their own paperwork.
    document_count: docs.length,
    onboarding: {
      steps: steps
        .slice()
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((s) => ({
          id: s.id, key: s.key, title: s.title, description: s.description,
          status: s.status, cta_label: s.cta_label, cta_route: s.cta_route,
        })),
      total: steps.length,
      done: steps.filter((s) => s.status === 'done').length,
    },
  }
}

function addDays(dateStr, n) {
  return new Date(new Date(dateStr).getTime() + n * 86400000).toISOString().slice(0, 10)
}
