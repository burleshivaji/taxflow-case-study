/**
 * AI presentation.
 *
 * The card answers five questions in a fixed order — what it did, what it
 * recommends, how sure it is, what the evidence is, what to do now. Everything
 * past the recommendation sits behind disclosure, so the default read is short
 * and the full reasoning is one click away.
 *
 * Two states override the confidence number entirely: sources that disagree,
 * and no evidence at all. A percentage is misleading in both, so they get their
 * own treatment rather than a slightly lower score.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Chip, Disclosure, Modal } from './ui'
import { Icon } from './icons'
import { relative } from '../utils/format'

const BAND_LABEL = { high: 'High confidence', medium: 'Check this one', low: 'Verify manually' }

export function Confidence({ value, band, showNumber = true, label }) {
  if (value === null || value === undefined) return null
  const b = band || (value >= 0.9 ? 'high' : value >= 0.75 ? 'medium' : 'low')
  return (
    <span className={`conf ${b} tip`} data-tip={`${BAND_LABEL[b]} — ${Math.round(value * 100)}% model confidence`}>
      <span className="conf-meter" aria-hidden>
        <i /><i /><i />
      </span>
      {showNumber && <span className="conf-num">{Math.round(value * 100)}%</span>}
      {label && <span className="tiny muted">{BAND_LABEL[b]}</span>}
    </span>
  )
}

export function AIBadge() {
  return (
    <Chip tone="ai" icon="ai_suggested">
      AI
    </Chip>
  )
}

const CITE_ICON = { document: 'document', rule: 'rule', prior_year: 'prior_year' }

export function Citations({ citations }) {
  if (!citations?.length) {
    return (
      <div className="banner warn">
        <Icon name="warning" size={15} />
        <div className="small">
          <span className="strong">No supporting evidence.</span> Nothing in the document set
          backs this up — treat it as a prompt to check, not a finding.
        </div>
      </div>
    )
  }
  return (
    <div className="stack gap-2">
      {citations.map((c) => {
        const inner = (
          <>
            <span className="cite-kind">
              <Icon name={CITE_ICON[c.kind] || 'document'} size={13} />
            </span>
            <div className="grow">
              <blockquote>{c.quote}</blockquote>
              <div className="tiny faint" style={{ marginTop: 4 }}>{c.locator}</div>
            </div>
            {c.deep_link && <Icon name="chevronRight" size={14} className="faint" />}
          </>
        )
        return c.deep_link ? (
          <Link key={c.id} to={c.deep_link} className="citation">
            {inner}
          </Link>
        ) : (
          <div key={c.id} className="citation">
            {inner}
          </div>
        )
      })}
    </div>
  )
}

const STATUS_CHIP = {
  accepted: { tone: 'ok', icon: 'verified', label: 'Accepted' },
  rejected: { tone: 'neutral', icon: 'reject', label: 'Rejected' },
  corrected: { tone: 'ai', icon: 'edit', label: 'Edited' },
  flagged: { tone: 'warn', icon: 'flag', label: 'Flagged' },
  clarification_requested: { tone: 'warn', icon: 'clarify', label: 'Asked client' },
}

export function AIInsightCard({
  insight, canAct, onAccept, onReject, onCorrect, onFlag, onClarify, defaultOpen = false,
}) {
  const [correcting, setCorrecting] = useState(false)
  const [asking, setAsking] = useState(false)
  const reviewed = insight.status !== 'pending'
  const conflicting = insight.evidence_state === 'conflicting'
  const missing = insight.evidence_state === 'missing'

  const status = STATUS_CHIP[insight.status]

  return (
    <>
      <article className={`card ai-card severity-${insight.severity}${reviewed ? ' reviewed' : ''}`}>
        <div className="card-body">
          <div className="row spread gap-3 wrap" style={{ marginBottom: 'var(--s-2)' }}>
            <div className="row gap-2 wrap">
              <AIBadge />
              {insight.severity === 'critical' && <Chip tone="danger" icon="warning">Needs attention</Chip>}
              {status && <Chip tone={status.tone} icon={status.icon}>{status.label}</Chip>}
            </div>
            {!conflicting && !missing && (
              <Confidence value={insight.confidence} band={insight.confidence_band} label />
            )}
          </div>

          <h4 style={{ lineHeight: 1.35 }}>{insight.title}</h4>
          <p className="muted" style={{ marginTop: 6, lineHeight: 1.55 }}>{insight.summary}</p>

          {/* Evidence problems outrank everything else on the card. */}
          {conflicting && (
            <div className="banner danger" style={{ marginTop: 'var(--s-3)' }}>
              <Icon name="warning" size={16} />
              <div>
                <div className="strong">Sources disagree</div>
                <div className="small" style={{ marginTop: 2 }}>{insight.conflict_note}</div>
                <div className="tiny" style={{ marginTop: 6, opacity: 0.85 }}>
                  A confidence score isn’t meaningful here. Resolve the conflict before accepting.
                </div>
              </div>
            </div>
          )}
          {missing && (
            <div className="banner warn" style={{ marginTop: 'var(--s-3)' }}>
              <Icon name="warning" size={16} />
              <div>
                <div className="strong">No supporting document</div>
                <div className="small" style={{ marginTop: 2 }}>
                  Nothing on file substantiates this amount.
                </div>
              </div>
            </div>
          )}

          {insight.recommended_action && (
            <div className="banner ai" style={{ marginTop: 'var(--s-3)' }}>
              <Icon name="next" size={15} />
              <div>
                <span className="strong">Suggested: </span>
                {insight.recommended_action}
              </div>
            </div>
          )}

          <Disclosure label="Review evidence" defaultOpen={defaultOpen}>
            {insight.what_it_did && (
              <div>
                <div className="eyebrow">What the AI did</div>
                <p className="small" style={{ marginTop: 4 }}>{insight.what_it_did}</p>
              </div>
            )}
            {insight.rationale && (
              <div>
                <div className="eyebrow">Why</div>
                <p className="small" style={{ marginTop: 4 }}>{insight.rationale}</p>
              </div>
            )}
            {insight.uncertainty && (
              <div>
                <div className="eyebrow">What it isn’t sure about</div>
                <p className="small" style={{ marginTop: 4 }}>{insight.uncertainty}</p>
              </div>
            )}
            <div>
              <div className="eyebrow" style={{ marginBottom: 6 }}>
                Evidence{insight.citations?.length ? ` (${insight.citations.length})` : ''}
              </div>
              <Citations citations={insight.citations} />
            </div>
          </Disclosure>

          {insight.status === 'corrected' && (
            <div className="banner" style={{ marginTop: 'var(--s-3)' }}>
              <Icon name="edit" size={15} />
              <div className="small">
                <span className="strong">Edited by {insight.reviewed_by?.name || 'a reviewer'}: </span>
                <span className="num" style={{ textDecoration: 'line-through', opacity: 0.6 }}>
                  {insight.suggested_value}
                </span>
                {' → '}
                <span className="num strong">{insight.corrected_value}</span>
                {insight.correction_note && (
                  <div className="muted" style={{ marginTop: 4 }}>{insight.correction_note}</div>
                )}
              </div>
            </div>
          )}

          {insight.status === 'clarification_requested' && insight.correction_note && (
            <div className="banner" style={{ marginTop: 'var(--s-3)' }}>
              <Icon name="clarify" size={15} />
              <div className="small">
                <span className="strong">Asked the client: </span>
                {insight.correction_note}
              </div>
            </div>
          )}
        </div>

        {canAct && !reviewed && (
          <div className="card-foot ai-actions">
            <span className="tiny faint grow">No changes are applied until you approve.</span>
            <div className="row gap-2 wrap">
              <button className="btn sm ghost" onClick={() => onReject(insight)}>Reject</button>
              <button className="btn sm ghost" onClick={() => onFlag?.(insight)}>
                <Icon name="flag" size={13} /> Flag issue
              </button>
              <button className="btn sm ghost" onClick={() => setAsking(true)}>
                <Icon name="clarify" size={13} /> Request clarification
              </button>
              <button className="btn sm" onClick={() => setCorrecting(true)}>
                <Icon name="edit" size={13} /> Edit value
              </button>
              <button
                className="btn sm primary"
                disabled={conflicting}
                title={conflicting ? 'Resolve the conflicting sources first' : undefined}
                onClick={() => onAccept(insight)}
              >
                Accept suggestion
              </button>
            </div>
          </div>
        )}

        {reviewed && insight.reviewed_by && (
          <div className="card-foot tiny faint">
            {status?.label || insight.status} by {insight.reviewed_by.name} · {relative(insight.reviewed_at)}
          </div>
        )}
      </article>

      {correcting && (
        <CorrectionModal
          insight={insight}
          onClose={() => setCorrecting(false)}
          onSubmit={async (payload) => {
            await onCorrect(insight, payload)
            setCorrecting(false)
          }}
        />
      )}

      {asking && (
        <ClarificationModal
          insight={insight}
          onClose={() => setAsking(false)}
          onSubmit={async (payload) => {
            await onClarify(insight, payload)
            setAsking(false)
          }}
        />
      )}
    </>
  )
}

/** Editing the value without leaving the review flow. */
export function CorrectionModal({ insight, onClose, onSubmit }) {
  const [value, setValue] = useState(insight.suggested_value || '')
  const [reason, setReason] = useState('wrong_value')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const reasons = [
    ['wrong_value', 'The value is wrong'],
    ['wrong_source', 'It read the wrong document or box'],
    ['out_of_date', 'A corrected document supersedes this'],
    ['not_applicable', 'The rule doesn’t apply to this client'],
    ['other', 'Something else'],
  ]

  return (
    <Modal
      title="Edit value"
      sub={insight.title}
      onClose={onClose}
      footer={
        <>
          <span className="tiny faint">The original suggestion is kept.</span>
          <div className="row gap-2">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button
              className="btn primary"
              disabled={busy || !value.trim()}
              onClick={async () => {
                setBusy(true)
                try {
                  await onSubmit({ corrected_value: value, reason, note, apply_to_field: true })
                } finally {
                  setBusy(false)
                }
              }}
            >
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </>
      }
    >
      <div className="stack gap-4">
        {insight.suggested_value && (
          <div className="banner">
            <Icon name="ai_suggested" size={15} />
            <div className="small">
              Suggested <span className="num strong">{insight.suggested_value}</span> at{' '}
              {Math.round(insight.confidence * 100)}% confidence.
            </div>
          </div>
        )}

        <div>
          <label className="field-label" htmlFor="corr-value">Correct value</label>
          <input id="corr-value" className="input num" value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
        </div>

        <div>
          <label className="field-label" htmlFor="corr-reason">Why was it wrong?</label>
          <select id="corr-reason" className="select" value={reason} onChange={(e) => setReason(e.target.value)}>
            {reasons.map(([k, l]) => (
              <option key={k} value={k}>{l}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="field-label" htmlFor="corr-note">Note for the file (optional)</label>
          <textarea
            id="corr-note"
            className="textarea"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Page 2 carries a corrected amount."
          />
        </div>
      </div>
    </Modal>
  )
}

/** Ask the client about an uncertain finding. Creates a tracked request. */
export function ClarificationModal({ insight, onClose, onSubmit }) {
  const suggested =
    insight.evidence_state === 'conflicting'
      ? 'We have two statements from the same employer showing different amounts. Could you confirm which one is current, or send the most recent copy?'
      : insight.evidence_state === 'missing'
        ? 'We have this amount on your return but no receipt on file. Could you upload the acknowledgement letter?'
        : `We'd like to confirm one figure before we file. ${insight.recommended_action || ''}`.trim()

  const [question, setQuestion] = useState(suggested)
  const [days, setDays] = useState(7)
  const [busy, setBusy] = useState(false)

  return (
    <Modal
      title="Request clarification"
      sub={insight.title}
      onClose={onClose}
      footer={
        <>
          <span className="tiny faint">Creates a request and a message for the client.</span>
          <div className="row gap-2">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button
              className="btn primary"
              disabled={busy || question.trim().length < 5}
              onClick={async () => {
                setBusy(true)
                try {
                  await onSubmit({ question, due_in_days: Number(days) })
                } finally {
                  setBusy(false)
                }
              }}
            >
              {busy ? 'Sending…' : 'Send to client'}
            </button>
          </div>
        </>
      }
    >
      <div className="stack gap-4">
        <div>
          <label className="field-label" htmlFor="clar-q">Your question</label>
          <textarea
            id="clar-q"
            className="textarea"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            style={{ minHeight: 120 }}
            autoFocus
          />
        </div>
        <div>
          <label className="field-label" htmlFor="clar-due">Needed within</label>
          <select id="clar-due" className="select" value={days} onChange={(e) => setDays(e.target.value)}>
            <option value={3}>3 days</option>
            <option value={7}>1 week</option>
            <option value={14}>2 weeks</option>
          </select>
        </div>
      </div>
    </Modal>
  )
}
