/**
 * Return workspace shell (challenge 04).
 *
 * The persistent context for everything about one return. The header — client,
 * stage, who owns the next action, deadline — stays put no matter which tab you
 * are in, so moving between a document, a task and a message never costs you
 * your sense of place. Tabs carry counts so you can see what's inside before
 * you go there.
 */
import { NavLink, Outlet, useOutletContext, useParams } from 'react-router-dom'
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { useCrumbs } from '../components/Shell'
import { Card, Chip, ErrorBlock, LoadingBlock } from '../components/ui'
import { DueChip, OwnerBanner, StageChip, StageTrack } from '../components/Status'
import { money } from '../utils/format'

export function useReturn() {
  return useOutletContext()
}

export default function ReturnLayout() {
  const { returnId } = useParams()
  const { isFirm, can } = useAuth()
  const { data, loading, error, reload } = useApi(`/returns/${returnId}`, { deps: [returnId] })

  useCrumbs(
    data
      ? [
          { label: isFirm ? 'Returns' : 'Home', to: isFirm ? '/returns' : '/home' },
          { label: `${data.client.name} · ${data.tax_year}` },
        ]
      : [],
    [data?.id, isFirm],
  )

  if (loading) return <LoadingBlock rows={8} />
  if (error) return <ErrorBlock error={error} onRetry={reload} />
  if (!data) return null

  const s = data.stats
  const tabs = [
    { to: '.', end: true, label: 'Overview' },
    // Line-by-line review is the firm's work, not the client's. A taxpayer
    // reading twenty schedule references is being shown the workings rather
    // than the answer — their summary lives on the overview.
    { to: 'review', label: 'Review', n: s.fields_total, needs: 'verify_value' },
    // For a client, paperwork and conversation are the same exchange — their
    // documents live inside Messages rather than on a tab of their own.
    { to: 'documents', label: 'Documents', n: s.documents, needs: 'verify_value' },
    { to: 'tasks', label: isFirm ? 'Tasks' : 'To-do' },
    { to: 'messages', label: 'Messages' },
    { to: 'questionnaire', label: 'Questions', n: s.questionnaire_total },
    // The AI tab is for people who can act on model output. An administrator
    // sees neither the reasoning nor the buttons, so the tab would be an empty
    // promise.
    { to: 'ai', label: 'AI', icon: 'ai_suggested', n: s.ai_pending, needs: 'view_ai_internals' },
  ].filter((t) => !t.needs || can(t.needs))

  return (
    <div className="page wide stack gap-4">
      {/* --- persistent return header ------------------------------------ */}
      <Card>
        <div className="card-body">
          <div className="row spread gap-4 wrap" style={{ alignItems: 'flex-start' }}>
            <div style={{ minWidth: 230 }}>
              <div className="row gap-2 wrap">
                <h1 style={{ fontSize: 'var(--t-xl)' }}>{data.client.name}</h1>
                {data.client.entity_type && <Chip tone="neutral">{data.client.entity_type}</Chip>}
                {data.client.segment === 'premium' && <Chip tone="ai">Premium</Chip>}
              </div>
              <div className="row gap-3 wrap small muted" style={{ marginTop: 4 }}>
                <span>{data.tax_year} Form {data.form_type}</span>
                {data.client.state && <span>{data.client.state}</span>}
                {isFirm && data.preparer && <span>Preparer: {data.preparer.name}</span>}
                {isFirm && data.reviewer && <span>Reviewer: {data.reviewer.name}</span>}
              </div>
            </div>

            <div className="row gap-2 wrap">
              <StageChip stage={data.stage} />
              <DueChip date={data.due_date} />
              {data.extension_filed && <Chip tone="neutral">Extension filed</Chip>}
              {data.refund_amount ? (
                <Chip tone="ok">Refund {money(data.refund_amount, { cents: false })}</Chip>
              ) : data.balance_due ? (
                <Chip tone="warn">Due {money(data.balance_due, { cents: false })}</Chip>
              ) : null}
            </div>
          </div>

          <div style={{ marginTop: 'var(--s-4)' }}>
            <StageTrack track={data.stage_track} />
          </div>

          <div style={{ marginTop: 'var(--s-4)' }}>
            <OwnerBanner stage={data.stage} blockedReason={data.blocked_reason} isFirm={isFirm} />
          </div>
        </div>

        <nav className="tabs" style={{ padding: '0 var(--s-4)' }} aria-label="Return sections">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
              {t.label}
              {t.n > 0 && <span className="n">{t.n}</span>}
            </NavLink>
          ))}
        </nav>
      </Card>

      <Outlet context={{ ret: data, reloadReturn: reload }} />
    </div>
  )
}
