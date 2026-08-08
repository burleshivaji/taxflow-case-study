/**
 * Client home.
 *
 * The mirror image of the CPA dashboard: same data, opposite editorial stance.
 * A taxpayer visits a handful of times a year, so the page leads with one
 * action and one status sentence, and pushes everything else below the fold.
 * Firm-internal detail (staffing, fees, model confidence, review notes) is
 * absent because the server never sends it — not because it is hidden in CSS.
 */
import { Link, useNavigate } from 'react-router-dom'
import { patch, post } from '../api/client'
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { useCrumbs } from '../components/Shell'
import { Card, CardHead, Chip, Empty, ErrorBlock, LoadingBlock, useToast } from '../components/ui'
import { DueChip, OwnerBanner, StageTrack, ThreadStatusChip } from '../components/Status'
import { Icon } from '../components/icons'
import { money, relative } from '../utils/format'

export default function ClientHome() {
  const { data, loading, error, reload } = useApi('/dashboard')
  const { user, refresh } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  useCrumbs([{ label: 'Home' }], [])

  if (loading) return <LoadingBlock rows={6} />
  if (error) return <ErrorBlock error={error} onRetry={reload} />
  if (data?.mode === 'firm') {
    navigate('/dashboard', { replace: true })
    return null
  }

  const head = data.headline
  const primary = data.primary_return

  const completeTask = async (t) => {
    await patch(`/tasks/${t.id}`, { status: 'done' })
    toast('Marked as done. Your tax team has been notified.')
    reload()
  }

  return (
    <div className="page stack gap-5" style={{ maxWidth: 1100 }}>
      <header className="page-head">
        <div className="page-title-group">
          <h1>Hello, {data.greeting_name}</h1>
          <p className="page-sub">
            {data.returns.length > 1 ? `${data.returns.length} returns for 2025` : 'Your 2025 tax return'}
          </p>
        </div>
        {data.onboarding.total > 0 && (
          <button
            className="btn ghost sm"
            onClick={async () => {
              await post('/onboarding/reset', {})
              await refresh()
              navigate('/onboarding')
            }}
          >
            Replay the welcome tour
          </button>
        )}
      </header>

      {/* --- which entity am I acting for? (business owners) -------------- */}
      {data.returns.length > 1 && (
        <div className="entity-bar">
          <Icon name="firm" size={16} className="faint" />
          <span className="small strong">You file for</span>
          <div className="row gap-2 wrap">
            {data.returns.map((r) => (
              <Link key={r.id} to={r.deep_link} className="entity-switch">
                <Icon name={r.client.kind === 'business' ? 'firm' : 'user'} size={14} />
                {r.client.name}
                <Chip tone={r.stage.owner_side === 'client' ? 'warn' : 'neutral'}>{r.stage.label}</Chip>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* --- one action, stated plainly ---------------------------------- */}
      <div className="hero">
        <div className="eyebrow" style={{ color: 'rgba(255,255,255,.75)' }}>
          {head.kind === 'task' ? 'Your next step' : head.kind === 'approval' ? 'Ready for you' : 'Where things stand'}
        </div>
        <h2 style={{ marginTop: 6 }}>{head.title}</h2>
        {head.detail && (
          <p style={{ marginTop: 8, opacity: 0.92, maxWidth: '58ch', lineHeight: 1.55 }}>{head.detail}</p>
        )}
        <div className="row gap-3 wrap" style={{ marginTop: 'var(--s-5)' }}>
          <Link to={head.cta_route} className="btn primary lg">{head.cta_label}</Link>
          {head.due_date && (
            <span className="row gap-2" style={{ opacity: 0.9 }}>
              <Icon name="calendar" size={15} />
              <span className="small">
                Needed by{' '}
                {new Date(head.due_date).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* --- status, in the client's words -------------------------------- */}
      {primary && (
        <Card>
          <CardHead
            title="Your return"
            sub={`${primary.tax_year} · ${primary.client.name}`}
            action={<Link to={primary.deep_link} className="btn sm">See details</Link>}
          />
          <div className="card-body stack gap-4">
            <OwnerBanner stage={primary.stage} blockedReason={primary.blocked_reason} isFirm={false} />

            <div>
              <div className="row spread" style={{ marginBottom: 'var(--s-2)' }}>
                <span className="small strong">{primary.stage.label}</span>
                <span className="tiny faint">Step {primary.stage.order} of {primary.stage.total}</span>
              </div>
              <StageTrack track={primary.stage_track || []} />
              <p className="small muted" style={{ marginTop: 'var(--s-3)' }}>{primary.stage.meaning}</p>
            </div>

            {(primary.refund_amount || primary.balance_due) && (
              <div className="grid grid-2">
                <div className="card card-pad">
                  <div className="stat">
                    <span className="stat-label">{primary.refund_amount ? 'Estimated refund' : 'Estimated amount due'}</span>
                    <span className="stat-value" style={{ color: primary.refund_amount ? 'var(--ok-ink)' : 'var(--ink)' }}>
                      {money(primary.refund_amount || primary.balance_due, { cents: false })}
                    </span>
                    <span className="stat-hint">Not final until your return is filed</span>
                  </div>
                </div>
                <div className="card card-pad">
                  <div className="stat">
                    <span className="stat-label">Questions answered</span>
                    <span className="stat-value">{data.questionnaire.answered}<span className="faint" style={{ fontSize: 'var(--t-lg)' }}>/{data.questionnaire.total}</span></span>
                    <Link className="stat-hint" to={`${primary.deep_link}/questionnaire`}>Continue answering</Link>
                  </div>
                </div>
              </div>
            )}

            {/* A client has one return, so there's no cross-return document
                view in their sidebar. That makes this the way back to their own
                paperwork — it can't be left to memory. */}
            <Link
              to={`${primary.deep_link}/messages?filter=documents`}
              className="list-row clickable"
              style={{ color: 'inherit' }}
            >
              <Icon name="documents" size={18} className="faint" />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="small strong">Documents you've sent us</div>
                <div className="tiny muted" style={{ marginTop: 2 }}>
                  {data.document_count > 0
                    ? `${data.document_count} on file — open any of them, or add another`
                    : 'Nothing yet. Upload anything your tax team has asked for.'}
                </div>
              </div>
              <Icon name="chevronRight" size={16} className="faint" />
            </Link>
          </div>
        </Card>
      )}

      <div className="split">
        {/* --- open items ------------------------------------------------- */}
        <Card>
          <CardHead
            title="Things we need from you"
            sub={data.open_item_count === 0 ? 'Nothing outstanding' : `${data.open_item_count} open`}
          />
          {data.open_items.length === 0 ? (
            <Empty icon="verified" title="You're all caught up" hint="We'll let you know the moment we need anything else." />
          ) : (
            <div>
              {data.open_items.map((t) => (
                <div key={t.id} className="list-row">
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row gap-2 wrap">
                      <span className="strong small">{t.title}</span>
                      {t.is_blocking && <Chip tone="critical">Holding things up</Chip>}
                    </div>
                    {t.description && <div className="tiny muted" style={{ marginTop: 2 }}>{t.description}</div>}
                    <div className="row gap-2" style={{ marginTop: 6 }}>
                      <DueChip date={t.due_date} />
                      <Link to={t.deep_link} className="tiny">Open</Link>
                    </div>
                  </div>
                  <button className="btn sm" onClick={() => completeTask(t)}>Mark done</button>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* --- messages ---------------------------------------------------- */}
        <Card>
          <CardHead
            title="Messages"
            sub={data.unread_messages ? `${data.unread_messages} waiting on you` : 'Nothing waiting on you'}
            action={<Link to="/messages" className="btn sm">All messages</Link>}
          />
          {data.messages.length === 0 ? (
            <Empty icon="thread" title="No conversations yet" hint="Anything your tax team asks will appear here — not in your email." />
          ) : (
            <div>
              {data.messages.map((t) => (
                <Link key={t.id} to={t.deep_link} className="list-row clickable" style={{ color: 'inherit' }}>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="row gap-2 wrap">
                      <span className="strong small truncate">{t.subject}</span>
                      <ThreadStatusChip thread={t} />
                    </div>
                    <div className="tiny muted truncate" style={{ marginTop: 2 }}>{t.last_message_preview}</div>
                  </div>
                  <span className="tiny faint nowrap">{relative(t.last_message_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      <p className="tiny faint center" style={{ paddingBottom: 'var(--s-6)' }}>
        Your tax team is Meridian CPA. Anything you send here is stored against your return, not in an inbox.
      </p>
    </div>
  )
}
