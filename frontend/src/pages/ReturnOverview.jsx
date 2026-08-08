/**
 * Return overview (challenge 06).
 *
 * The status question answered five ways at once: where it is, what already
 * happened, what happens next, who owns it, and what is blocking. Staff get the
 * internal timeline; clients get the same events with internal churn filtered
 * out server-side, so neither audience is reading a different history.
 */
import { Link } from 'react-router-dom'
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { Bar, Card, CardHead, Chip, Empty, LoadingBlock } from '../components/ui'
import { Timeline } from '../components/Status'
import { Icon } from '../components/icons'
import { money, shortDate } from '../utils/format'
import { useReturn } from './ReturnLayout'

export default function ReturnOverview() {
  const { ret } = useReturn()
  const { isFirm } = useAuth()
  const { data: events, loading } = useApi(`/returns/${ret.id}/events`, { deps: [ret.id] })
  const { data: tasks } = useApi(`/tasks?return_id=${ret.id}&status=open&status=in_progress&status=blocked`, { deps: [ret.id] })

  const s = ret.stats

  return (
    <div className="split rail">
      <div className="stack gap-4">
        {/* --- what has to happen next --------------------------------- */}
        <Card>
          <CardHead
            title="What happens next"
            sub={ret.stage.meaning}
            action={<Chip tone={ret.stage.owner_side === 'client' ? 'warn' : 'brand'}>{ret.stage.next_action}</Chip>}
          />
          <div className="card-body">
            {tasks?.items?.length ? (
              <div className="stack gap-3">
                {tasks.items.slice(0, 5).map((t) => (
                  <Link key={t.id} to={t.deep_link} className="row gap-3" style={{ color: 'inherit', textDecoration: 'none' }}>
                    <span
                      aria-hidden
                      style={{
                        width: 8, height: 8, borderRadius: '50%', marginTop: 6, flexShrink: 0,
                        background: t.is_blocking ? 'var(--danger)' : t.owner_side === 'client' ? 'var(--warn)' : 'var(--brand)',
                      }}
                    />
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="small strong" style={{ display: 'block' }}>{t.title}</span>
                      <span className="tiny faint">
                        {t.owner_side === 'client' ? 'Client owns this' : `${t.owner?.name || 'Firm'} owns this`}
                        {t.due_date && ` · due ${shortDate(t.due_date)}`}
                      </span>
                    </span>
                    {t.is_blocking && <Chip tone="critical">Blocking</Chip>}
                  </Link>
                ))}
                {tasks.items.length > 5 && (
                  <Link to="tasks" className="small">See all {tasks.items.length} open items</Link>
                )}
              </div>
            ) : (
              <Empty icon="verified" title="Nothing outstanding" hint="No open items on this return." />
            )}
          </div>
        </Card>

        {/* --- history -------------------------------------------------- */}
        <Card>
          <CardHead
            title="What's already happened"
            sub={isFirm ? 'Full internal history' : 'Your return, start to now'}
          />
          <div className="card-body">
            {loading ? <LoadingBlock rows={4} /> : <Timeline events={events} />}
          </div>
        </Card>
      </div>

      {/* --- side summary ------------------------------------------------ */}
      <div className="stack gap-4 sticky-pane">
        {isFirm && (
          <Card>
            <CardHead title="Preparation progress" />
            <div className="card-body stack gap-4">
              <div>
                <div className="row spread small" style={{ marginBottom: 6 }}>
                  <span className="muted">Values verified</span>
                  <span className="num strong">{s.fields_verified}/{s.fields_total}</span>
                </div>
                <Bar value={s.verified_pct} tone={s.verified_pct === 100 ? 'ok' : ''} label="Verified fields" />
              </div>
              <div>
                <div className="row spread small" style={{ marginBottom: 6 }}>
                  <span className="muted">Questionnaire</span>
                  <span className="num strong">{s.questionnaire_answered}/{s.questionnaire_total}</span>
                </div>
                <Bar
                  value={s.questionnaire_total ? (s.questionnaire_answered / s.questionnaire_total) * 100 : 0}
                  tone="warn"
                  label="Questions answered"
                />
              </div>
              <div className="grid grid-2 gap-3">
                <Link to="documents" className="card card-pad" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div className="num strong" style={{ fontSize: 'var(--t-xl)' }}>{s.documents}</div>
                  <div className="tiny faint">Documents</div>
                </Link>
                <Link to="ai" className="card card-pad" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div className="num strong" style={{ fontSize: 'var(--t-xl)', color: s.ai_pending ? 'var(--ai-ink)' : 'inherit' }}>{s.ai_pending}</div>
                  <div className="tiny faint">AI items pending</div>
                </Link>
              </div>
              <Link to="review" className="btn primary block">Open review workspace</Link>
            </div>
          </Card>
        )}

        <Card>
          <CardHead title="Return summary" />
          <div className="card-body stack gap-3">
            <Row label="Tax year" value={ret.tax_year} />
            <Row label="Form" value={ret.form_type} />
            <Row label="Deadline" value={shortDate(ret.due_date)} />
            {ret.agi != null && <Row label="Adjusted gross income" value={money(ret.agi, { cents: false })} mono />}
            {ret.refund_amount ? (
              <Row label="Estimated refund" value={money(ret.refund_amount)} mono tone="ok" />
            ) : ret.balance_due ? (
              <Row label="Estimated balance due" value={money(ret.balance_due)} mono />
            ) : null}
            {ret.filed_at && <Row label="Filed" value={shortDate(ret.filed_at)} />}
            {isFirm && ret.fee_estimate != null && <Row label="Fee estimate" value={money(ret.fee_estimate)} mono />}
          </div>
          {!isFirm && (
            <div className="card-foot tiny faint">
              These figures are estimates until your return is filed.
            </div>
          )}
        </Card>

        <Card>
          <CardHead title="Jump to" />
          <div className="card-body stack gap-2">
            {[
              // Line-by-line review is firm work, so the client is never sent
              // to a screen they'd only be bounced back from.
              ...(isFirm
                ? [
                  ['review', 'field', 'Line-by-line review', `${s.fields_total} values`],
                  ['documents', 'document', 'Documents', `${s.documents} uploaded`],
                ]
                : [['messages?filter=documents', 'document', 'Documents you’ve sent', `${s.documents} on file`]]),
              ['tasks', 'task', isFirm ? 'Tasks' : 'To-do', 'Open items and requests'],
              ['messages', 'thread', 'Messages', 'Conversations about this return'],
              [
                'questionnaire',
                'question',
                'Questions',
                `${s.questionnaire_answered} of ${s.questionnaire_total} answered`,
              ],
            ].map(([to, icon, label, hint]) => (
              <Link key={to} to={to} className="rail-link">
                <span className="rail-glyph"><Icon name={icon} size={14} /></span>
                <span className="grow">
                  <span className="small strong" style={{ display: 'block' }}>{label}</span>
                  <span className="tiny faint">{hint}</span>
                </span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

function Row({ label, value, mono, tone }) {
  return (
    <div className="row spread gap-3">
      <span className="small muted">{label}</span>
      <span
        className={`small strong ${mono ? 'num' : ''}`}
        style={{ color: tone === 'ok' ? 'var(--ok-ink)' : undefined }}
      >
        {value}
      </span>
    </div>
  )
}
