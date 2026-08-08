/**
 * Returns list (challenges 06 + 09).
 *
 * Where breadth lives. Filters are held in the URL so a filtered view is a
 * shareable link — "the four returns blocked on a client" is a URL you can
 * paste to a colleague, which is a small thing that removes a lot of "which
 * ones did you mean?".
 */
import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { qs } from '../api/client'
import { useApi, useDebounced } from '../state/useApi'
import { useCrumbs } from '../components/Shell'
import { Avatar, Card, Chip, Empty, ErrorBlock, LoadingBlock } from '../components/ui'
import { DueChip, PriorityChip, PriorityReasons, StageChip } from '../components/Status'
import { money } from '../utils/format'
import { Icon } from '../components/icons'

const SORTS = [
  ['priority', 'Most urgent'],
  ['due', 'Deadline'],
  ['client', 'Client name'],
  ['updated', 'Recently updated'],
]

export default function ReturnsList() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  useCrumbs([{ label: 'Returns' }], [])

  const q = params.get('q') || ''
  const stages = params.getAll('stage')
  const band = params.get('band') || ''
  const owner = params.get('owner') || ''
  const sort = params.get('sort') || 'priority'
  const page = Number(params.get('page') || 1)
  const debouncedQ = useDebounced(q, 280)

  const { data: stageMeta } = useApi('/returns-by-stage')
  const path = useMemo(
    () => `/returns${qs({ q: debouncedQ, stage: stages, band, owner, sort, page, page_size: 25 })}`,
    [debouncedQ, stages.join(','), band, owner, sort, page],
  )
  const { data, loading, error, reload } = useApi(path, { deps: [path] })

  const update = (patchObj, { resetPage = true } = {}) => {
    const next = new URLSearchParams(params)
    Object.entries(patchObj).forEach(([k, v]) => {
      next.delete(k)
      if (Array.isArray(v)) v.forEach((x) => next.append(k, x))
      else if (v) next.set(k, v)
    })
    if (resetPage) next.delete('page')
    setParams(next, { replace: true })
  }

  const toggleStage = (key) => {
    const next = stages.includes(key) ? stages.filter((s) => s !== key) : [...stages, key]
    update({ stage: next })
  }

  const activeFilters = stages.length + (band ? 1 : 0) + (owner ? 1 : 0) + (q ? 1 : 0)

  return (
    <div className="page stack gap-4">
      <header className="page-head">
        <div className="page-title-group">
          <h1>Returns</h1>
          <p className="page-sub">
            {loading ? 'Loading…' : `${data?.total ?? 0} return${data?.total === 1 ? '' : 's'} in your view`}
            {activeFilters > 0 && ` · ${activeFilters} filter${activeFilters === 1 ? '' : 's'} applied`}
          </p>
        </div>
        <div className="row gap-2 wrap">
          <select className="select" style={{ width: 190 }} value={sort} onChange={(e) => update({ sort: e.target.value })}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {activeFilters > 0 && (
            <button className="btn ghost" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
              Clear filters
            </button>
          )}
        </div>
      </header>

      {/* --- filter bar --------------------------------------------------- */}
      <Card className="card-pad">
        <div className="stack gap-4">
          <div className="row gap-3 wrap">
            <div className="search-anchor" style={{ maxWidth: 340 }}>
              <Icon name="search" size={15} className="search-glyph" />
              <input
                className="search-input"
                placeholder="Filter by client name…"
                value={q}
                onChange={(e) => update({ q: e.target.value })}
                aria-label="Filter returns"
              />
            </div>
            <div className="segmented">
              {[['', 'Everyone'], ['me', 'Assigned to me'], ['unassigned', 'Unassigned']].map(([v, l]) => (
                <button key={v} aria-pressed={owner === v} onClick={() => update({ owner: v })}>{l}</button>
              ))}
            </div>
            <div className="segmented">
              {[['', 'All urgency'], ['critical', 'Critical'], ['high', 'High']].map(([v, l]) => (
                <button key={v} aria-pressed={band === v} onClick={() => update({ band: v })}>{l}</button>
              ))}
            </div>
          </div>

          <div className="row gap-2 wrap">
            {(stageMeta || []).map((s) => (
              <button
                key={s.key}
                className="filter-chip tip"
                data-tip={s.meaning}
                aria-pressed={stages.includes(s.key)}
                onClick={() => toggleStage(s.key)}
              >
                {s.label}
                <span className="n">{s.count}</span>
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* --- results ------------------------------------------------------ */}
      {error && <ErrorBlock error={error} onRetry={reload} />}
      {loading && <Card><LoadingBlock rows={8} /></Card>}

      {data && data.items.length === 0 && (
        <Card>
          <Empty
            icon="search"
            title="No returns match these filters"
            hint="Try clearing a filter, or search for a client by name."
            action={<button className="btn" onClick={() => setParams(new URLSearchParams(), { replace: true })}>Clear all filters</button>}
          />
        </Card>
      )}

      {data && data.items.length > 0 && (
        <Card>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Stage</th>
                  <th className="hide-sm">Owner of next action</th>
                  <th className="hide-sm">Preparer</th>
                  <th className="hide-sm">Outcome</th>
                  <th>Due</th>
                  <th>Urgency</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => navigate(r.deep_link)}>
                    <td style={{ minWidth: 190 }}>
                      <div className="strong">{r.client.name}</div>
                      <div className="tiny faint">
                        {r.tax_year} {r.form_type}
                        {r.client.entity_type && ` · ${r.client.entity_type}`}
                        {r.complexity === 'complex' && ' · complex'}
                      </div>
                      <PriorityReasons priority={r.priority} max={2} />
                    </td>
                    <td>
                      <StageChip stage={r.stage} />
                      {r.blocked_reason && (
                        <div className="tiny row gap-1" style={{ color: 'var(--danger-ink)', marginTop: 4 }}>
                          <Icon name="warning" size={12} /> {r.blocked_reason}
                        </div>
                      )}
                    </td>
                    <td className="hide-sm">
                      <Chip tone={r.priority.owner_side === 'client' ? 'warn' : r.priority.owner_side === 'none' ? 'ok' : 'brand'}>
                        {r.priority.owner_side === 'none' ? 'Complete' : r.priority.owner_side === 'client' ? 'Client' : 'Firm'}
                      </Chip>
                    </td>
                    <td className="hide-sm">
                      {r.preparer ? (
                        <span className="row gap-2"><Avatar user={r.preparer} size="sm" /><span className="small truncate">{r.preparer.name}</span></span>
                      ) : (
                        <span className="faint small">Unassigned</span>
                      )}
                    </td>
                    <td className="hide-sm num small">
                      {r.refund_amount ? <span style={{ color: 'var(--ok-ink)' }}>+{money(r.refund_amount, { cents: false })}</span>
                        : r.balance_due ? <span>−{money(r.balance_due, { cents: false })}</span>
                        : <span className="faint">—</span>}
                    </td>
                    <td><DueChip date={r.due_date} /></td>
                    <td><PriorityChip priority={r.priority} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.pages > 1 && (
            <div className="card-foot row spread gap-3">
              <span className="small muted">
                Page {data.page} of {data.pages} · {data.total} returns
              </span>
              <div className="row gap-2">
                <button className="btn sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) }, { resetPage: false })}>Previous</button>
                <button className="btn sm" disabled={page >= data.pages} onClick={() => update({ page: String(page + 1) }, { resetPage: false })}>Next</button>
              </div>
            </div>
          )}
        </Card>
      )}

      <p className="tiny faint">
        Urgency is computed server-side from deadline pressure, blocking items, ageing client
        requests and the AI backlog. Hover any urgency badge to see the reasons for that row.
        <Link to="/system" style={{ marginLeft: 6 }}>How this works</Link>
      </p>
    </div>
  )
}
