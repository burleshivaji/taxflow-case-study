/**
 * The firm administrator's dashboard.
 *
 * Her day is staffing and deadlines. Deliberately none of the preparer's
 * dashboard — no recommended return to review, no AI queue, no client
 * corrections — because she can't act on any of it, and offering work somebody
 * isn't allowed to do is worse than offering none.
 */
import { Link } from 'react-router-dom'
import { post } from '../api/client'
import { useApi } from '../state/useApi'
import { useCrumbs } from '../components/Shell'
import { Avatar, Card, CardHead, Chip, Empty, useToast } from '../components/ui'
import { Icon } from '../components/icons'
import { DueChip, StageChip } from '../components/Status'

export default function AdminDashboard({ data, reload }) {
  const toast = useToast()
  useCrumbs([{ label: 'Dashboard' }], [])

  const remind = async (ret) => {
    try {
      const res = await post(`/firm/returns/${ret.id}/remind`, {})
      toast(`Reminder sent — ${res.items_chased} item${res.items_chased === 1 ? '' : 's'} chased.`)
      reload()
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  const h = data.headline

  return (
    <div className="page stack gap-5">
      <header className="page-head">
        <div className="page-title-group">
          <h1>Good {greeting()}, {data.greeting_name}</h1>
          <p className="page-sub">
            {h.returns} returns · {h.clients} clients · {h.staff} staff
          </p>
        </div>
        <Link to="/admin" className="btn primary">
          <Icon name="admin" size={14} /> Firm settings
        </Link>
      </header>

      {/* --- what needs a decision from her ------------------------------ */}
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
        <div className="stack gap-4">
          {/* --- work with nobody on it -------------------------------- */}
          <Card>
            <CardHead
              title="Needs someone assigned"
              sub="Nothing moves until these have a name against them"
              action={
                <Link to="/admin" className="btn sm">
                  Assign
                </Link>
              }
            />
            {data.needs_assignment.length === 0 ? (
              <Empty icon="verified" title="Everything is staffed" />
            ) : (
              <div>
                {data.needs_assignment.map((r) => (
                  <div key={r.id} className="list-row">
                    <div className="grow" style={{ minWidth: 0 }}>
                      <Link to={r.deep_link} className="small strong truncate" style={{ display: 'block' }}>
                        {r.client.name}
                      </Link>
                      <div className="tiny faint">
                        {r.tax_year} {r.form_type} ·{' '}
                        {!r.preparer ? 'No preparer' : 'No reviewer'}
                      </div>
                    </div>
                    <StageChip stage={r.stage} />
                    <DueChip date={r.due_date} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* --- past the deadline ------------------------------------- */}
          <Card>
            <CardHead title="Past their deadline" />
            {data.overdue.length === 0 ? (
              <Empty icon="verified" title="Nothing overdue" />
            ) : (
              <div>
                {data.overdue.map((r) => (
                  <div key={r.id} className="list-row">
                    <div className="grow" style={{ minWidth: 0 }}>
                      <Link to={r.deep_link} className="small strong truncate" style={{ display: 'block' }}>
                        {r.client.name}
                      </Link>
                      <div className="tiny faint">
                        {r.preparer ? r.preparer.name : 'Unassigned'} · {r.stage.label}
                      </div>
                    </div>
                    <DueChip date={r.due_date} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="stack gap-4">
          {/* --- who is carrying what ---------------------------------- */}
          <Card>
            <CardHead title="Team workload" />
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Staff</th>
                    <th>Assigned</th>
                    <th>Overdue</th>
                    <th className="hide-sm">This week</th>
                  </tr>
                </thead>
                <tbody>
                  {data.team.map((t) => (
                    <tr key={t.user.id}>
                      <td>
                        <span className="row gap-2">
                          <Avatar user={t.user} size="sm" />
                          <span style={{ minWidth: 0 }}>
                            <span className="small strong truncate" style={{ display: 'block' }}>
                              {t.user.name}
                            </span>
                            <span className="tiny faint">{t.roles.join(' · ')}</span>
                          </span>
                        </span>
                      </td>
                      <td className="num">{t.assigned}</td>
                      <td>
                        {t.overdue > 0 ? (
                          <Chip tone="danger">{t.overdue}</Chip>
                        ) : (
                          <span className="faint num">0</span>
                        )}
                      </td>
                      <td className="hide-sm num">{t.due_this_week}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card-foot">
              <Link to="/admin" className="btn sm">
                Reassign work
              </Link>
            </div>
          </Card>

          {/* --- clients sitting on something --------------------------- */}
          <Card>
            <CardHead title="Waiting on the client" sub="Candidates for a reminder" />
            {data.chase_list.length === 0 ? (
              <Empty icon="verified" title="Nobody is holding us up" />
            ) : (
              <div>
                {data.chase_list.map((r) => (
                  <div key={r.id} className="list-row">
                    <div className="grow" style={{ minWidth: 0 }}>
                      <Link to={r.deep_link} className="small strong truncate" style={{ display: 'block' }}>
                        {r.client.name}
                      </Link>
                      <div className="tiny faint">
                        {r.counts.open_client_items} open item
                        {r.counts.open_client_items === 1 ? '' : 's'}
                        {r.blocked_reason ? ' · blocked' : ''}
                      </div>
                    </div>
                    <button className="btn sm" onClick={() => remind(r)}>
                      <Icon name="send" size={13} /> Remind
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* --- where everything is ------------------------------------ */}
          <Card>
            <CardHead title="Where everything is" />
            <div className="card-body stack gap-3">
              {data.stage_counts.map((s) => (
                <Link key={s.key} to={`/returns?stage=${s.key}`} className="row gap-3 tip stage-row" data-tip={s.meaning}>
                  <span className="small grow truncate">{s.label}</span>
                  <span className="bar" style={{ width: 84 }}>
                    <span
                      style={{ width: `${Math.min(100, (s.count / Math.max(1, data.headline.returns)) * 240)}%` }}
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
        </div>
      </div>
    </div>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'
}
