/**
 * The administrator's client tracker.
 *
 * Dana does no tax work, but she answers the phone. When a client rings and
 * asks "where is my return?", she needs to give a straight answer in a few
 * seconds — without opening a document or reading a figure she has no business
 * seeing.
 *
 * So this is deliberately not a returns list. It carries no amounts, no
 * documents and no model output. It carries exactly what she can say out loud:
 * which stage it's at, whose move it is, what it's waiting on, who's handling
 * it, and when it's due. Search is by client name, because that is what the
 * caller gives her.
 */
import { useMemo, useState } from 'react'
import { qs } from '../api/client'
import { useApi } from '../state/useApi'
import { useCrumbs } from '../components/Shell'
import { Avatar, Card, CardHead, Chip, Empty, ErrorBlock, LoadingBlock } from '../components/ui'
import { DueChip, StageChip } from '../components/Status'
import { Icon } from '../components/icons'

const OWNER = {
  client: { label: 'With the client', tone: 'warn', icon: 'user' },
  firm: { label: 'With us', tone: 'brand', icon: 'firm' },
  none: { label: 'Finished', tone: 'ok', icon: 'verified' },
}

export default function ClientTracker() {
  const [q, setQ] = useState('')
  const [side, setSide] = useState('all')
  useCrumbs([{ label: 'Client tracker' }])
  const { data, loading, error, reload } = useApi(`/returns${qs({ page_size: 200 })}`)

  const rows = useMemo(() => {
    let out = data?.items || []
    if (q.trim()) {
      const n = q.trim().toLowerCase()
      out = out.filter((r) => r.client.name.toLowerCase().includes(n))
    }
    if (side !== 'all') out = out.filter((r) => (r.stage.owner_side || 'none') === side)
    return out
  }, [data, q, side])

  if (loading) return <LoadingBlock rows={8} />
  if (error) return <ErrorBlock error={error} onRetry={reload} />

  const all = data?.items || []
  const withClient = all.filter((r) => r.stage.owner_side === 'client').length
  const withUs = all.filter((r) => r.stage.owner_side === 'firm').length
  const done = all.filter((r) => r.stage.key === 'filed').length

  return (
    <div className="page stack gap-5">
      <header className="page-head">
        <div className="page-title-group">
          <h1>Client tracker</h1>
          <p className="page-sub">
            Where every return has got to, so you can answer a client without
            opening their file.
          </p>
        </div>
      </header>

      <div className="grid grid-3">
        <Stat value={withUs} label="Waiting on us" hint="The next move is the firm's" tone="brand" />
        <Stat value={withClient} label="Waiting on the client" hint="Chase these if they call" tone="warn" />
        <Stat value={done} label="Filed" hint="Nothing left to do" tone="ok" />
      </div>

      <Card>
        <CardHead
          title="Every client"
          sub="Search the name the caller gives you"
          action={
            <div className="segmented" role="group" aria-label="Filter by who owns the next step">
              {[['all', 'All'], ['firm', 'With us'], ['client', 'With them']].map(([k, label]) => (
                <button key={k} aria-pressed={side === k} onClick={() => setSide(k)}>{label}</button>
              ))}
            </div>
          }
        />

        <div className="card-body tight">
          <div className="row gap-2" style={{ maxWidth: 340 }}>
            <Icon name="search" size={15} className="faint" />
            <input
              className="input grow"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Client name…"
              aria-label="Search by client name"
            />
          </div>
        </div>

        {rows.length === 0 ? (
          <Empty
            icon="search"
            title="No client by that name"
            hint="Try part of the name — the tracker matches anywhere in it."
          />
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Where it is</th>
                  <th>Whose move</th>
                  <th>What it's waiting on</th>
                  <th>Handled by</th>
                  <th className="right">Due</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const owner = OWNER[r.stage.owner_side || 'none'] || OWNER.none
                  return (
                    <tr key={r.id} style={{ cursor: 'default' }}>
                      <td>
                        <span className="strong">{r.client.name}</span>
                        <span className="tiny faint" style={{ display: 'block' }}>
                          {r.tax_year} {r.form_type}
                        </span>
                      </td>
                      <td>
                        <StageChip stage={r.stage} />
                        <span className="tiny faint" style={{ display: 'block', marginTop: 3, maxWidth: 260 }}>
                          Step {r.stage.order} of {r.stage.total}
                        </span>
                      </td>
                      <td>
                        <span className={`chip ${owner.tone}`}>
                          <Icon name={owner.icon} size={11} /> {owner.label}
                        </span>
                      </td>
                      <td>
                        <span className="small" style={{ display: 'block', maxWidth: 300 }}>
                          {/* Said in the words she can repeat down the phone. */}
                          {r.blocked_reason || r.stage.next_action}
                        </span>
                      </td>
                      <td>
                        {r.preparer ? (
                          <span className="row gap-2">
                            <Avatar user={r.preparer} size="sm" />
                            <span className="small truncate">{r.preparer.name}</span>
                          </span>
                        ) : (
                          <Chip tone="critical">Nobody yet</Chip>
                        )}
                      </td>
                      <td className="right">
                        <DueChip date={r.due_date} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="card-foot tiny faint">
          Stage and ownership only. Figures, documents and model output aren’t
          shown here — running the firm isn’t a reason to read them.
        </div>
      </Card>
    </div>
  )
}

function Stat({ value, label, hint, tone }) {
  return (
    <div className={`card card-pad stat-card ${tone}`}>
      <div className="stat">
        <span className="stat-value">{value}</span>
        <span className="stat-label">{label}</span>
        <span className="stat-hint">{hint}</span>
      </div>
    </div>
  )
}
