/**
 * Cross-return AI review queue.
 *
 * Triage at firm scale: the values the model was least sure about, worst first,
 * regardless of which return they sit on. This is the screen that turns "the AI
 * extracted 553 values" into an afternoon's work with a visible end.
 */
import { Link, useNavigate } from 'react-router-dom'
import { post } from '../api/client'
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { useCrumbs } from '../components/Shell'
import { Card, CardHead, Chip, Empty, ErrorBlock, LoadingBlock, useToast } from '../components/ui'
import { AIInsightCard, Confidence } from '../components/AI'
import { money } from '../utils/format'

export default function AIQueue() {
  const { can } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  useCrumbs([{ label: 'AI review queue' }], [])

  const { data, loading, error, reload } = useApi('/ai/queue?limit=25')
  const { data: insights, reload: reloadInsights } = useApi('/ai/outputs?status=pending')

  const verify = async (field) => {
    try {
      await post(`/fields/${field.id}/verify`, {})
      toast(`${field.line_ref} verified.`)
      reload()
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  const act = async (verb, insight, payload) => {
    try {
      const res = await post(`/ai/outputs/${insight.id}/${verb}`, payload || {})
      toast(
        {
          accept: 'Accepted.',
          reject: 'Rejected.',
          correct: 'Value updated.',
          flag: 'Flagged for a second opinion.',
          'request-clarification': 'Sent to the client.',
        }[verb] || 'Done.',
      )
      reloadInsights()
      if (verb === 'request-clarification' && res?.deep_link) navigate(res.deep_link)
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  if (error) return <ErrorBlock error={error} onRetry={reload} />

  const critical = (insights?.items || []).filter((i) => i.severity === 'critical').slice(0, 4)

  return (
    <div className="page stack gap-5">
      <header className="page-head">
        <div className="page-title-group">
          <h1>AI review queue</h1>
          <p className="page-sub">
            Lowest-confidence extractions first, across every return you can see.
            {data && ` ${data.pending_insights} insight${data.pending_insights === 1 ? '' : 's'} also await a decision.`}
          </p>
        </div>
      </header>

      {critical.length > 0 && (
        <section className="stack gap-3">
          <div className="row gap-2">
            <h2 style={{ fontSize: 'var(--t-lg)' }}>Needs attention</h2>
            <Chip tone="danger">{critical.length}</Chip>
          </div>
          <div className="grid grid-2">
            {critical.map((i) => (
              <AIInsightCard
                key={i.id}
                insight={i}
                canAct={can('verify_value')}
                onAccept={(x) => act('accept', x)}
                onReject={(x) => act('reject', x)}
                onCorrect={(x, p) => act('correct', x, p)}
                onFlag={(x) => act('flag', x, { reason: 'needs_second_opinion' })}
                onClarify={(x, p) => act('request-clarification', x, p)}
              />
            ))}
          </div>
        </section>
      )}

      <Card>
        <CardHead
          title="Values the model was least sure about"
          sub="Verify against the source, or open the return line to correct it"
        />
        {loading && <LoadingBlock rows={8} />}
        {data && data.items.length === 0 && (
          <Empty icon="verified" title="Queue is clear" hint="Every AI-extracted value you can see has been checked." />
        )}
        {data && data.items.length > 0 && (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Return line</th>
                  <th>Value</th>
                  <th>Confidence</th>
                  <th>Sources</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <div className="small strong truncate">{f.client_name}</div>
                      <div className="tiny faint">{f.tax_year}</div>
                    </td>
                    <td>
                      <div className="small">{f.label}</div>
                      <div className="tiny faint num">{f.form} {f.line_ref}</div>
                    </td>
                    <td className="num small strong">{f.display_value || money(f.value)}</td>
                    <td><Confidence value={f.confidence} band={f.confidence_band} label /></td>
                    <td className="small muted">{f.source_count}</td>
                    <td className="right">
                      <div className="row gap-2" style={{ justifyContent: 'flex-end' }}>
                        <Link to={f.deep_link} className="btn sm">Inspect</Link>
                        {can('verify_value') && (
                          <button className="btn sm primary" onClick={() => verify(f)}>Verify</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="card-foot tiny faint">
          Verifying records your name against the value. Editing it instead sends it back for
          review.
        </div>
      </Card>
    </div>
  )
}
