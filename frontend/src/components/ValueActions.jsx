/**
 * What a person may do to a single value.
 *
 * The buttons come from `field.actions`, which the server computed against the
 * caller's role — so the UI never re-implements the permission rules, and a
 * disabled control always has a reason attached rather than being mutely grey.
 */
import { useState } from 'react'
import { post } from '../api/client'
import { Chip, Modal, useToast } from './ui'
import { Icon } from './icons'
import { money, relative } from '../utils/format'

/* A client-side set of these used to live here: confirm, dispute, and suggest
 * a different figure. The line-by-line figures are firm-only now, so there is
 * no screen a client could reach them from, and no role holds the capabilities.
 * The history below still renders the ones that were raised while the screen
 * existed — they are part of the record. */

/* --------------------------------------------------------------- staff --- */
export function StaffValueActions({ field, onDone }) {
  const [reopening, setReopening] = useState(false)
  const toast = useToast()
  const a = field.actions || {}

  const act = async (path, body, message) => {
    try {
      await post(`/fields/${field.id}/${path}`, body || {})
      toast(message)
      onDone?.()
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  return (
    <>
      <div className="row gap-2 wrap">
        {a.verify && (
          <button className="btn sm primary" onClick={() => act('verify', {}, 'Verified.')}>
            <Icon name="verified" size={13} /> Verify
          </button>
        )}
        {a.lock && (
          <button className="btn sm" onClick={() => act('lock', {}, 'Locked.')}>
            <Icon name="locked" size={13} /> Lock
          </button>
        )}
        {a.reopen && (
          <button className="btn sm" onClick={() => setReopening(true)}>
            <Icon name="edit" size={13} /> Reopen
          </button>
        )}
        {!a.verify && !a.lock && !a.reopen && field.locked_reason && (
          <span className="small muted row gap-2">
            <Icon name="locked" size={13} />
            {field.locked_reason}
          </span>
        )}
      </div>

      {reopening && (
        <ReopenModal
          field={field}
          onClose={() => setReopening(false)}
          onSubmit={async (body) => {
            await act('reopen', body, 'Reopened. The reason is on the record.')
            setReopening(false)
          }}
        />
      )}
    </>
  )
}

function ReopenModal({ field, onClose, onSubmit }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Modal
      title="Reopen this value"
      sub={`${field.line_ref} — ${field.label}`}
      onClose={onClose}
      footer={
        <>
          <span className="tiny faint">The reason appears in the return’s history.</span>
          <div className="row gap-2">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button
              className="btn primary"
              disabled={busy || reason.trim().length < 3}
              onClick={async () => {
                setBusy(true)
                try {
                  await onSubmit({ reason })
                } finally {
                  setBusy(false)
                }
              }}
            >
              {busy ? 'Reopening…' : 'Reopen'}
            </button>
          </div>
        </>
      }
    >
      <div className="stack gap-3">
        <div className="banner warn">
          <Icon name="warning" size={15} />
          <span className="small">
            This value was locked after approval. Reopening it is recorded against your name.
          </span>
        </div>
        <div>
          <label className="field-label" htmlFor="reopen-reason">Why are you reopening it?</label>
          <textarea
            id="reopen-reason"
            className="textarea"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Client sent a corrected W-2 after sign-off."
            autoFocus
          />
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------ history --- */
const KIND_TONE = {
  ai_extracted: 'ai',
  client_confirmed: 'ok',
  client_disputed: 'warn',
  client_proposed: 'warn',
  staff_proposed: 'warn',
  preparer_edited: 'neutral',
  reviewer_verified: 'ok',
  proposal_accepted: 'ok',
  proposal_rejected: 'neutral',
  locked: 'neutral',
  reopened: 'warn',
}

export function ValueHistory({ revisions }) {
  if (!revisions?.length) return <p className="small muted">No history yet.</p>
  return (
    <ol className="stack gap-3">
      {revisions.map((r) => (
        <li key={r.id} className="value-step">
          <div className="row spread gap-3 wrap">
            <Chip tone={KIND_TONE[r.kind] || 'neutral'}>{r.kind_label}</Chip>
            <span className="tiny faint nowrap">{relative(r.created_at)}</span>
          </div>
          {(r.previous_value !== null || r.new_value !== null) && (
            <div className="small num" style={{ marginTop: 4 }}>
              {r.previous_value !== null && r.previous_value !== r.new_value && (
                <>
                  <span style={{ textDecoration: 'line-through', opacity: 0.55 }}>
                    {money(r.previous_value)}
                  </span>{' '}
                  →{' '}
                </>
              )}
              <span className="strong">{money(r.new_value ?? r.previous_value)}</span>
            </div>
          )}
          {r.note && <div className="small muted" style={{ marginTop: 4 }}>{r.note}</div>}
          <div className="row gap-2 wrap tiny faint" style={{ marginTop: 4 }}>
            {r.actor && <span>{r.actor.name}</span>}
            {r.actor_role && <span>· {r.actor_role}</span>}
            {r.status === 'pending' && <Chip tone="warn">Awaiting a decision</Chip>}
            {r.status === 'rejected' && <Chip tone="neutral">Declined</Chip>}
          </div>
          {r.resolution_note && (
            <div className="small muted" style={{ marginTop: 4 }}>
              {r.resolved_by?.name}: {r.resolution_note}
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}
