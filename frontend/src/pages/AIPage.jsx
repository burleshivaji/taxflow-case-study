/**
 * AI centre for one return.
 *
 * Grouped by what the reader should do, not by model taxonomy: items needing a
 * decision first, then the history of what was already decided.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { post, qs } from '../api/client'
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { Card, CardHead, Chip, Empty, ErrorBlock, LoadingBlock, useToast } from '../components/ui'
import { AIInsightCard } from '../components/AI'
import { useReturn } from './ReturnLayout'

const VIEWS = [
  ['pending', 'Needs a decision'],
  ['accepted', 'Accepted'],
  ['corrected', 'Edited'],
  ['flagged', 'Flagged'],
  ['rejected', 'Rejected'],
  ['all', 'All'],
]

export default function AIPage() {
  const { ret, reloadReturn } = useReturn()
  const { can, isFirm } = useAuth()
  const toast = useToast()
  const [params] = useSearchParams()
  const [view, setView] = useState('pending')
  const navigate = useNavigate()
  const focusId = Number(params.get('insight')) || null

  const path = useMemo(
    () => `/ai/outputs${qs({ return_id: ret.id, status: view === 'all' ? undefined : [view] })}`,
    [ret.id, view],
  )
  const { data, loading, error, reload } = useApi(path, { deps: [path] })

  const act = async (verb, insight, payload) => {
    try {
      const res = await post(`/ai/outputs/${insight.id}/${verb}`, payload || {})
      const msg = {
        accept: 'Accepted. The linked value is now verified.',
        reject: 'Rejected. It stays in the history.',
        correct: 'Value updated.',
        flag: 'Flagged for a second opinion.',
        'request-clarification': 'Sent to the client.',
      }[verb]
      toast(msg || 'Done.')
      reload()
      reloadReturn()
      if (verb === 'request-clarification' && res?.deep_link) navigate(res.deep_link)
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  if (error) return <ErrorBlock error={error} onRetry={reload} />

  const s = data?.summary
  const canAct = isFirm && can('verify_value')

  return (
    <div className="split rail">
      <div className="stack gap-4">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div className="page-title-group">
            <h2>AI findings</h2>
            <p className="page-sub">Nothing here has changed the return.</p>
          </div>
        </div>

        <div className="row spread gap-3 wrap">
          <div className="segmented">
            {VIEWS.map(([v, l]) => (
              <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
                {l}
              </button>
            ))}
          </div>
          {s && (
            <div className="row gap-2 wrap">
              {s.critical > 0 && <Chip tone="danger" icon="warning">{s.critical} need attention</Chip>}
              <Chip tone="neutral">{s.pending} awaiting a decision</Chip>
            </div>
          )}
        </div>

        {loading && (
          <Card>
            <LoadingBlock rows={6} />
          </Card>
        )}

        {data && data.items.length === 0 && (
          <Card>
            <Empty
              icon="verified"
              title={view === 'pending' ? 'Nothing needs your decision' : 'Nothing here'}
              hint={
                view === 'pending'
                  ? 'Every AI item on this return has been reviewed.'
                  : 'Try another filter.'
              }
            />
          </Card>
        )}

        {data?.items.map((insight) => (
          <AIInsightCard
            key={insight.id}
            insight={insight}
            canAct={canAct}
            defaultOpen={insight.id === focusId}
            onAccept={(i) => act('accept', i)}
            onReject={(i) => act('reject', i)}
            onCorrect={(i, payload) => act('correct', i, payload)}
            onFlag={(i) => act('flag', i, { reason: 'needs_second_opinion' })}
            onClarify={(i, payload) => act('request-clarification', i, payload)}
          />
        ))}
      </div>

      <div className="stack gap-4 sticky-pane">
        <Card>
          <CardHead title="Reading confidence" />
          <div className="card-body stack gap-3">
            {(data?.bands || []).map((b) => (
              <div key={b.key}>
                <div className={`conf ${b.key}`} style={{ marginBottom: 4 }}>
                  <span className="conf-meter" aria-hidden>
                    <i /><i /><i />
                  </span>
                  <span className="conf-num">{b.label}</span>
                </div>
                <p className="tiny muted">{b.guidance}</p>
              </div>
            ))}
          </div>
          <div className="card-foot tiny faint">
            Confidence reflects how cleanly a value was read — not whether it’s right for this
            taxpayer.
          </div>
        </Card>

        <Card>
          <CardHead title="Your options" />
          <div className="card-body stack gap-3 small">
            {[
              ['Accept suggestion', 'Marks the linked value verified under your name.'],
              ['Edit value', 'Replace it. The original suggestion is kept alongside.'],
              ['Reject', 'Dismiss it. Stays in the history.'],
              ['Flag issue', 'Park it for a second opinion. Nothing changes.'],
              ['Request clarification', 'Sends the client a tracked question.'],
            ].map(([t, d]) => (
              <div key={t}>
                <div className="strong">{t}</div>
                <div className="muted tiny" style={{ marginTop: 2 }}>{d}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
