/**
 * Status presentation.
 *
 * Everything reads from the API's stage object, which already resolved the
 * right wording for the caller's audience — the component never picks a label
 * itself.
 *
 * Colour rule: stages are neutral. Only two states earn colour — complete
 * (green) and blocked/overdue (red). Ownership is said in words, not encoded in
 * a hue nobody has learned.
 */
import { Chip } from './ui'
import { Icon } from './icons'
import { dueLabel, relative } from '../utils/format'

export function StageChip({ stage, blocked = false, showMeaning = true }) {
  if (!stage) return null
  const tone = blocked ? 'danger' : stage.key === 'filed' ? 'ok' : 'neutral'
  return (
    <span className={showMeaning ? 'tip' : undefined} data-tip={showMeaning ? stage.meaning : undefined}>
      <Chip tone={tone} dot={!blocked}>
        {stage.label}
      </Chip>
    </span>
  )
}

/** Who owns the next action — stated plainly. */
export function OwnerBanner({ stage, blockedReason, isFirm }) {
  if (!stage) return null
  const side = stage.owner_side
  const who =
    side === 'none'
      ? 'Nothing outstanding'
      : side === 'client'
        ? isFirm ? 'Waiting on the client' : 'Your turn'
        : isFirm ? 'Waiting on the firm' : 'We’re working on it'

  return (
    <div className={`owner-banner ${blockedReason ? 'blocked' : side}`}>
      <Icon name={blockedReason ? 'warning' : side === 'none' ? 'success' : side === 'client' ? 'user' : 'firm'} size={17} />
      <div className="grow">
        <div className="strong">{who}</div>
        <div className="small" style={{ opacity: 0.9 }}>
          {blockedReason ? `Blocked — ${blockedReason}` : stage.next_action}
        </div>
      </div>
    </div>
  )
}

export function StageTrack({ track, compact = false }) {
  if (!track?.length) return null
  return (
    <div className="stage-track">
      {track.map((s) => (
        <div key={s.key} className={`stage-node ${s.state} tip`} data-tip={`${s.label} — ${s.meaning}`}>
          <span className="rail" />
          {!compact && <span className="cap truncate">{s.label}</span>}
        </div>
      ))}
    </div>
  )
}

/** Compact read-out: step N of 8 plus progress. */
export function StageSummary({ stage }) {
  if (!stage) return null
  return (
    <div className="stack gap-2">
      <div className="row spread gap-3">
        <StageChip stage={stage} />
        <span className="tiny faint num">
          Step {stage.order} of {stage.total}
        </span>
      </div>
      <div className="bar thin">
        <span
          style={{ width: `${stage.progress_pct}%` }}
          className={stage.key === 'filed' ? 'ok' : ''}
        />
      </div>
    </div>
  )
}

export function PriorityChip({ priority }) {
  if (!priority) return null
  // Only urgent work gets colour. "Medium" and "low" stay neutral so the
  // critical rows actually stand out.
  const tone = priority.band === 'critical' ? 'danger' : priority.band === 'high' ? 'warn' : 'neutral'
  return (
    <span className="tip" data-tip={priority.reasons?.join(' · ') || 'No urgency signals'}>
      <Chip tone={tone}>{priority.band_label}</Chip>
    </span>
  )
}

/** The ranker's reasoning, shown plainly. */
export function PriorityReasons({ priority, max = 3 }) {
  if (!priority?.reasons?.length) return null
  return (
    <ul className="reason-list">
      {priority.reasons.slice(0, max).map((r, i) => (
        <li key={i} className="tiny muted">
          {r}
        </li>
      ))}
    </ul>
  )
}

export function DueChip({ date }) {
  const d = dueLabel(date)
  return (
    <Chip tone={d.tone === 'critical' ? 'danger' : d.tone === 'warn' ? 'warn' : 'neutral'}>
      {d.text}
    </Chip>
  )
}

/** Wording and meaning come from the API, so "Can't start yet" means the same
 *  thing on every screen and nobody has to guess what "blocked" implies. */
export function TaskStatusChip({ task, status }) {
  const label = task?.status_label
  const meaning = task?.status_meaning
  const tone = task?.status_tone
  if (!label) {
    // Fallback for the few call sites that only have a bare status string.
    const t = { open: 'neutral', in_progress: 'brand', blocked: 'danger', done: 'ok' }
    const l = { open: 'To do', in_progress: 'In progress', blocked: 'Can’t start yet', done: 'Done' }
    return <Chip tone={t[status] || 'neutral'}>{l[status] || status}</Chip>
  }
  return (
    <span className="tip" data-tip={meaning}>
      <Chip tone={tone}>{label}</Chip>
    </span>
  )
}

export function ThreadStatusChip({ thread }) {
  if (thread.status === 'resolved') return <Chip tone="ok">Resolved</Chip>
  const waitingClient = thread.next_action_side === 'client'
  return (
    <Chip tone={waitingClient ? 'warn' : 'neutral'} dot>
      {waitingClient ? 'Awaiting client' : 'Awaiting firm'}
    </Chip>
  )
}

const EVENT_ICON = {
  stage_change: 'next',
  document: 'document',
  task: 'task',
  message: 'thread',
  ai: 'ai_suggested',
  approval: 'verified',
  edit: 'edit',
}

export function Timeline({ events, emptyHint = 'Nothing has happened yet.' }) {
  if (!events?.length) return <p className="small muted">{emptyHint}</p>
  return (
    <ol className="timeline">
      {events.map((e) => (
        <li key={e.id} className={`timeline-item ${e.kind}`}>
          <span className="timeline-dot">
            <Icon name={EVENT_ICON[e.kind] || 'dot'} size={11} />
          </span>
          <div className="row spread gap-3 wrap">
            <span className="strong small">{e.title}</span>
            <span className="tiny faint nowrap">{relative(e.created_at)}</span>
          </div>
          {e.detail && <div className="small muted" style={{ marginTop: 2 }}>{e.detail}</div>}
          <div className="row gap-2" style={{ marginTop: 4 }}>
            {e.actor && <span className="tiny faint">{e.actor}</span>}
            {e.visibility === 'internal' && <Chip tone="neutral">Internal</Chip>}
          </div>
        </li>
      ))}
    </ol>
  )
}
