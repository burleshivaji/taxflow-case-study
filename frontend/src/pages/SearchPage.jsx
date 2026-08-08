/**
 * Full search results (challenges 04 + 09).
 *
 * The federated view behind the topbar's quick search. Results are grouped by
 * object type and every row is a deep link, so search doubles as the escape
 * hatch when navigation fails someone.
 */
import { Link, useSearchParams } from 'react-router-dom'
import { useApi, useDebounced } from '../state/useApi'
import { useCrumbs } from '../components/Shell'
import { Card, CardHead, Empty, LoadingBlock } from '../components/ui'
import { Icon } from '../components/icons'

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const debounced = useDebounced(q, 260)
  useCrumbs([{ label: 'Search' }], [])

  const { data, loading } = useApi(
    debounced.trim().length >= 2 ? `/search?q=${encodeURIComponent(debounced)}&limit_per_type=20` : null,
    { skip: debounced.trim().length < 2, deps: [debounced] },
  )

  return (
    <div className="page stack gap-4" style={{ maxWidth: 980 }}>
      <header className="page-head">
        <div className="page-title-group">
          <h1>Search</h1>
          <p className="page-sub">
            {data ? `${data.total} result${data.total === 1 ? '' : 's'} for “${data.query}”` : 'Across returns, documents, return lines, tasks, conversations and questions'}
          </p>
        </div>
      </header>

      <Card className="card-pad">
        <div className="search-anchor" style={{ maxWidth: '100%' }}>
          <Icon name="search" size={15} className="search-glyph" />
          <input
            className="search-input"
            value={q}
            onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
            placeholder="Search everything you have access to…"
            aria-label="Search"
            autoFocus
          />
        </div>
      </Card>

      {loading && <Card><LoadingBlock rows={6} /></Card>}

      {q.trim().length < 2 && (
        <Card>
          <Empty
            icon="search"
            title="Type at least two characters"
            hint="Try a client name, a form number like 1099, a return line like “mortgage interest”, or a phrase from a task."
          />
        </Card>
      )}

      {data?.total === 0 && (
        <Card>
          <Empty icon="search" title={`Nothing matched “${data.query}”`} hint="Search only covers records your current role can see." />
        </Card>
      )}

      {data?.groups.map((g) => (
        <Card key={g.type}>
          <CardHead title={g.label} sub={`${g.items.length} match${g.items.length === 1 ? '' : 'es'}`} />
          <div>
            {g.items.map((item) => (
              <Link key={item.id} to={item.deep_link} className="list-row clickable" style={{ color: 'inherit' }}>
                <Icon name={g.type} size={15} />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="small strong truncate" style={{ display: 'block' }}>{item.title}</span>
                  <span className="tiny faint truncate" style={{ display: 'block' }}>{item.subtitle}</span>
                </span>
                <Icon name="chevronRight" size={15} className="faint" />
              </Link>
            ))}
          </div>
        </Card>
      ))}
    </div>
  )
}
