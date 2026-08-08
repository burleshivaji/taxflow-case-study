/**
 * CPA dashboard.
 *
 * Opens with one recommended return and the reasons it was chosen, not a wall
 * of counters. The counters below are filters into work — every tile lands on
 * the filtered list it describes.
 */
import { Link, useNavigate } from 'react-router-dom'
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { useCrumbs } from '../components/Shell'
import { Avatar, Card, CardHead, Chip, Empty, ErrorBlock, LoadingBlock } from '../components/ui'
import { Icon } from '../components/icons'
import { DueChip, PriorityChip, PriorityReasons, StageChip } from '../components/Status'
import AdminDashboard from './AdminDashboard'
import { money, relative } from '../utils/format'

export default function Dashboard() {
  const { data, loading, error, reload } = useApi('/dashboard')
  const { user } = useAuth()
  const navigate = useNavigate()
  useCrumbs([{ label: 'Dashboard' }], [])

  if (loading) return <LoadingBlock rows={7} />
  if (error) return <ErrorBlock error={error} onRetry={reload} />
  if (data?.mode === 'client') {
    navigate('/home', { replace: true })
    return null
  }
  // An administrator gets a staffing dashboard, not a review one.
  if (data?.mode === 'admin') return <AdminDashboard data={data} reload={reload} />

  const focus = data.focus
  // The server decides whose action this is, because only it knows the
  // viewer's capabilities. Fall back to treating it as theirs.
  const next = focus?.your_next_action || {
    label: focus?.priority?.next_action || '',
    is_yours: true,
  }

  return (
    <div className="page stack gap-5">
      <header className="page-head">
        <div className="page-title-group">
          <h1>Good {greeting()}, {data.greeting_name}</h1>
          {/* A reviewer sees the firm's whole caseload; a preparer sees a book.
              Saying "assigned to you" to both would be wrong for one of them. */}
          <p className="page-sub">
            {data.counts.returns} returns · {user?.scope_description || 'in your view'}
          </p>
        </div>
        <Link to="/returns" className="btn">
          All returns
        </Link>
      </header>

      {/* --- the recommendation ------------------------------------------ */}
      {focus ? (
        <Card className="focus-card">
          <div className="focus-main">
            <div className="eyebrow">{focus.your_next_action?.is_yours ? 'Start here' : 'Keep an eye on'}</div>
            <h2 style={{ marginTop: 6 }}>
              <Link to={focus.deep_link}>{focus.client.name}</Link>
            </h2>
            <div className="row gap-2 wrap" style={{ marginTop: 'var(--s-2)' }}>
              <span className="small muted">
                {focus.tax_year} {focus.form_type}
              </span>
              <span className="faint">·</span>
              <StageChip stage={focus.stage} />
              {/* "Do this now" is an instruction. Don't issue it on a return
                  whose next step belongs to someone else — the overdue days
                  already appear under "Why this one". */}
              {focus.priority.band === 'critical' && next.is_yours && (
                <PriorityChip priority={focus.priority} />
              )}
            </div>

            <div style={{ marginTop: 'var(--s-4)' }}>
              <div className="eyebrow">Why this one</div>
              <ul className="stack gap-1" style={{ marginTop: 6 }}>
                {focus.priority.reasons.map((r, i) => (
                  <li key={i} className="small row gap-2">
                    <Icon name="dot" size={7} className="faint" />
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* The stage's next step is a fact about the return, not an
              instruction. Where it belongs to someone else, say whose it is and
              offer the reader something they can actually do. */}
          <div className="focus-side">
            <div className="stack gap-1">
              <span className="eyebrow">Next action</span>
              <span className="strong">{next.label}</span>
              {!next.is_yours && (
                <span className="small muted">Waiting on {next.waiting_on}</span>
              )}
              {!next.is_yours && next.instead && (
                <span className="small" style={{ marginTop: 4 }}>
                  You can still: {next.instead}
                </span>
              )}
              {focus.counts.blocking > 0 && (
                <span className="small" style={{ color: 'var(--danger-ink)' }}>
                  {focus.counts.blocking} blocking item{focus.counts.blocking === 1 ? '' : 's'}
                </span>
              )}
            </div>
            <Link
              to={`${focus.deep_link}/review`}
              className={`btn block ${next.is_yours ? 'primary' : ''}`}
            >
              {next.is_yours ? 'Open review workspace' : 'Open the return'}
            </Link>
          </div>
        </Card>
      ) : (
        <Card>
          <Empty
            icon="verified"
            title="Nothing needs you right now"
            hint="Every return you can see is filed or waiting on someone else."
          />
        </Card>
      )}

      {/* A "client corrections" queue used to sit here. It came out when the
          line-by-line figures moved firm-side: a client has no screen to
          propose a change from any more, so a queue of them would be showing
          work that can no longer arrive. Clients raise things in Messages. */}

      {/* --- counters that are actually filters --------------------------- */}
      <div className="grid grid-4">
        {data.cards.map((c) => (
          <Link key={c.key} to={c.link} className={`kpi tone-${c.tone}`}>
            <div className="stat">
              <span className="stat-value">{c.value}</span>
              <span className="stat-label">{c.label}</span>
              <span className="stat-hint">{c.hint}</span>
            </div>
          </Link>
        ))}
      </div>

      <div className="split">
        {/* --- the queue ------------------------------------------------- */}
        <Card>
          <CardHead
            title="Your queue"
            action={
              <Link to="/returns" className="btn sm">
                Open list
              </Link>
            }
          />
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Client</th>
                  <th className="hide-sm">Stage</th>
                  <th className="hide-sm">Due</th>
                  <th>Priority</th>
                </tr>
              </thead>
              <tbody>
                {data.priority_queue.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => navigate(r.deep_link)}>
                    <td>
                      <div className="strong truncate">{r.client.name}</div>
                      <div className="tiny faint">
                        {r.tax_year} {r.form_type}
                      </div>
                      <div style={{ marginTop: 4 }}>
                        <PriorityReasons priority={r.priority} max={2} />
                      </div>
                    </td>
                    <td className="hide-sm">
                      <StageChip stage={r.stage} />
                    </td>
                    <td className="hide-sm">
                      <DueChip date={r.due_date} />
                    </td>
                    <td>
                      <PriorityChip priority={r.priority} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="stack gap-4">
          {/* --- stage board ---------------------------------------------- */}
          <Card>
            <CardHead title="Where everything is" />
            <div className="card-body stack gap-3">
              {data.stage_counts.map((s) => (
                <Link
                  key={s.key}
                  to={`/returns?stage=${s.key}`}
                  className="row gap-3 tip stage-row"
                  data-tip={s.meaning}
                >
                  <span className="small grow truncate">{s.label}</span>
                  <span className="bar" style={{ width: 92 }}>
                    <span
                      style={{
                        width: `${Math.min(100, (s.count / Math.max(1, data.counts.returns)) * 240)}%`,
                      }}
                      className={s.key === 'filed' ? 'ok' : ''}
                    />
                  </span>
                  <span className="num small strong" style={{ width: 24, textAlign: 'right' }}>
                    {s.count}
                  </span>
                </Link>
              ))}
            </div>
          </Card>

          {/* --- my tasks -------------------------------------------------- */}
          <Card>
            <CardHead
              title="Assigned to you"
              sub={data.task_summary.overdue > 0 ? `${data.task_summary.overdue} overdue` : undefined}
              action={
                <Link to="/tasks" className="btn sm">
                  All tasks
                </Link>
              }
            />
            {data.my_tasks.length === 0 ? (
              <Empty icon="verified" title="Nothing assigned to you" />
            ) : (
              <div>
                {data.my_tasks.map((t) => (
                  <Link key={t.id} to={t.deep_link} className="list-row clickable" style={{ color: 'inherit' }}>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="small strong truncate">{t.title}</div>
                      <div className="tiny faint">{t.client_name}</div>
                    </div>
                    {t.is_blocking && <Chip tone="danger">Blocking</Chip>}
                    <DueChip date={t.due_date} />
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* --- awaiting reply -------------------------------------------- */}
          {data.messages_awaiting_reply.length > 0 && (
            <Card>
              <CardHead title="Waiting on your reply" />
              <div>
                {data.messages_awaiting_reply.map((t) => (
                  <Link key={t.id} to={t.deep_link} className="list-row clickable" style={{ color: 'inherit' }}>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="small strong truncate">{t.subject}</div>
                      <div className="tiny faint truncate">{t.last_message_preview}</div>
                    </div>
                    <span className="tiny faint nowrap">{relative(t.last_message_at)}</span>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* --- reviewer queue ------------------------------------------------ */}
      {data.reviewer_queue?.length > 0 && (
        <Card>
          <CardHead title="Awaiting your sign-off" />
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Client</th>
                  <th className="hide-sm">Preparer</th>
                  <th className="hide-sm">Refund / due</th>
                  <th>Due</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.reviewer_queue.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => navigate(`${r.deep_link}/review`)}>
                    <td>
                      <span className="strong">{r.client.name}</span>
                      <div className="tiny faint">
                        {r.tax_year} {r.form_type}
                      </div>
                    </td>
                    <td className="hide-sm">
                      <span className="row gap-2">
                        <Avatar user={r.preparer} size="sm" />
                        <span className="small">{r.preparer?.name}</span>
                      </span>
                    </td>
                    <td className="hide-sm num small">
                      {r.refund_amount ? `+${money(r.refund_amount)}` : money(r.balance_due)}
                    </td>
                    <td>
                      <DueChip date={r.due_date} />
                    </td>
                    <td className="right">
                      <span className="btn sm">Review</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* --- admin capacity ------------------------------------------------ */}
      {data.team?.length > 0 && (
        <Card>
          <CardHead title="Team capacity" />
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Staff</th>
                  <th>Assigned</th>
                  <th>Needs attention</th>
                  <th>In review</th>
                  <th>Avg. urgency</th>
                </tr>
              </thead>
              <tbody>
                {data.team.map((t) => (
                  <tr key={t.user.id}>
                    <td>
                      <span className="row gap-2">
                        <Avatar user={t.user} size="sm" />
                        <span className="small strong">{t.user.name}</span>
                      </span>
                    </td>
                    <td className="num">{t.assigned}</td>
                    <td>
                      {t.critical > 0 ? (
                        <Chip tone="danger">{t.critical}</Chip>
                      ) : (
                        <span className="faint num">0</span>
                      )}
                    </td>
                    <td className="num">{t.in_review}</td>
                    <td style={{ width: 160 }}>
                      <div className="row gap-2">
                        <span className="bar grow">
                          <span
                            style={{ width: `${t.avg_score}%` }}
                            className={t.avg_score > 60 ? 'danger' : t.avg_score > 40 ? 'warn' : ''}
                          />
                        </span>
                        <span className="tiny num">{t.avg_score}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'
}
