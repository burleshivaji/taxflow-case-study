/**
 * The interaction-affordance system.
 *
 * One component renders every value on every screen, so the review table, the
 * summary card and the client's return can't drift into three different visual
 * languages for the same idea.
 *
 *   underline  -> where the value came from (dashed = AI, solid = typed)
 *   colour     -> its state
 *   cursor     -> what happens if you interact
 *   anything immutable says why on hover
 */
import { useEffect, useRef, useState } from 'react'
import { money } from '../utils/format'
import { Chip } from './ui'
import { Icon } from './icons'

export const STATE_LABEL = {
  ai_suggested: 'AI suggestion',
  needs_approval: 'Review required',
  verified: 'Verified',
  editable: 'Editable',
  calculated: 'Calculated',
  locked: 'Locked',
}

const STATE_TONE = {
  ai_suggested: 'ai',
  needs_approval: 'warn',
  verified: 'ok',
  editable: 'neutral',
  calculated: 'neutral',
  locked: 'neutral',
}

export function StateChip({ state, label }) {
  return (
    <Chip tone={STATE_TONE[state] || 'neutral'} icon={state}>
      {label || STATE_LABEL[state] || state}
    </Chip>
  )
}

/**
 * `field` is the serialized ReturnField. It already carries `editable`,
 * `locked_reason` and `state_meaning` resolved against the caller's role, so
 * this component never has to know the permission rules itself.
 */
export function FieldValue({ field, onOpen, onSave, compact = false, withEditButton = false }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  if (!field) return <span className="faint">—</span>

  const state = field.state
  const canEdit = field.editable && Boolean(onSave)
  const isImmutable = state === 'locked' || state === 'calculated'

  const startEdit = (e) => {
    e.stopPropagation()
    if (!canEdit) return
    setDraft(field.value === null || field.value === undefined ? '' : String(field.value))
    setEditing(true)
  }

  const commit = async () => {
    const n = Number(String(draft).replace(/[$,]/g, ''))
    setEditing(false)
    if (Number.isNaN(n) || n === Number(field.value)) return
    await onSave(n)
  }

  if (editing) {
    return (
      <span className="inline-edit" onClick={(e) => e.stopPropagation()}>
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit()
            if (e.key === 'Escape') setEditing(false)
          }}
          aria-label={`Edit ${field.label}`}
        />
        <button className="btn sm primary" onMouseDown={(e) => e.preventDefault()} onClick={commit}>
          Save
        </button>
        <button className="btn sm ghost" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </span>
    )
  }

  // Immutable values stay inspectable — clicking a calculated line opens its
  // formula, which is usually what the reader wanted anyway.
  //
  // What a click does depends on what the caller wired up, and the tooltip has
  // to match. Where there's somewhere to go (the return list, where clicking
  // selects a line) click opens and double-click edits. Where there isn't —
  // the detail pane, which is already showing the source — a single click
  // edits, because promising "click to see the source" and doing nothing is
  // worse than offering no affordance at all.
  const canOpen = Boolean(onOpen)
  const interactive = canOpen || canEdit
  const tip = isImmutable
    ? field.locked_reason || field.state_meaning
    : canOpen && canEdit
      ? 'Click to see the source · double-click to edit'
      : canOpen
        ? 'Click to see where this came from'
        : canEdit
          ? 'Click to edit'
          : field.locked_reason || field.state_meaning

  const primary = (e) => {
    e.stopPropagation()
    if (canOpen) onOpen(field)
    else if (canEdit) startEdit(e)
  }

  const value = (
    <span
      className={`affordance is-${state} tip`}
      data-tip={tip}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : -1}
      onClick={primary}
      onDoubleClick={canOpen ? startEdit : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          primary(e)
        }
        if (e.key === 'e' && canEdit) startEdit(e)
      }}
    >
      <Icon name={state} size={13} className="glyph" />
      <span className="val">{field.display_value || money(field.value)}</span>
      {!compact && field.source_count > 0 && (
        <span className="tiny faint nowrap">{field.source_count} source{field.source_count === 1 ? '' : 's'}</span>
      )}
    </span>
  )

  if (!withEditButton || !canEdit) return value

  return (
    <span className="row gap-2">
      {value}
      <button className="btn sm" onClick={startEdit}>
        <Icon name="edit" size={13} /> Edit
      </button>
    </span>
  )
}

/** The in-product key, shown on the interaction-system page and in review. */
export function AffordanceLegend({ states }) {
  if (!states?.length) return null
  return (
    <div className="affordance-legend">
      {states.map((s) => (
        <div className="legend-row" key={s.key}>
          <span className={`affordance is-${s.key}`} style={{ cursor: 'default' }}>
            <Icon name={s.key} size={13} className="glyph" />
            <span className="val">$4,820.00</span>
          </span>
          <div>
            <div className="strong">{STATE_LABEL[s.key] || s.label}</div>
            <div className="small muted">{s.meaning}</div>
            <div className="tiny faint" style={{ marginTop: 4 }}>{s.affordance}</div>
          </div>
        </div>
      ))}
    </div>
  )
}
