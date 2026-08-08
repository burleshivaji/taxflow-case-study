/**
 * "Connected to" rail (challenge 04).
 *
 * The anti-getting-lost device. Whatever object you are looking at, the rail
 * lists every object it touches and the link that gets you there — and because
 * the links are real routes, the browser back button always returns you to the
 * exact place you left, including scroll position and query state.
 */
import { Link, useLocation } from 'react-router-dom'
import { useApi } from '../state/useApi'
import { Card, CardHead, Skeleton } from './ui'
import { Icon } from './icons'
import { titleCase } from '../utils/format'

const TYPE_LABEL = {
  field: 'Return lines',
  document: 'Source documents',
  task: 'Tasks',
  thread: 'Conversations',
}

export default function ContextRail({ objectType, objectId, title = 'Connected to' }) {
  const location = useLocation()
  const { data, loading } = useApi(
    objectType && objectId ? `/context/${objectType}/${objectId}` : null,
    { skip: !objectType || !objectId, deps: [objectType, objectId] },
  )

  if (!objectType || !objectId) return null

  const grouped = (data?.related || []).reduce((acc, item) => {
    ;(acc[item.type] ||= []).push(item)
    return acc
  }, {})

  return (
    <Card>
      <CardHead
        title={title}
        sub={data ? `${data.related.length} linked object${data.related.length === 1 ? '' : 's'}` : undefined}
      />
      <div className="card-body" style={{ padding: 'var(--s-3)' }}>
        {loading && (
          <div className="stack gap-3" style={{ padding: 'var(--s-2)' }}>
            <Skeleton h={14} w="70%" />
            <Skeleton h={14} w="90%" />
            <Skeleton h={14} w="55%" />
          </div>
        )}

        {data && (
          <>
            <Link
              to={data.return.deep_link}
              className="rail-link"
              state={{ from: location.pathname + location.search }}
            >
              <span className="rail-glyph"><Icon name="return" size={14} /></span>
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="small strong truncate" style={{ display: 'block' }}>{data.return.client_name}</span>
                <span className="tiny faint">{data.return.tax_year} · {data.return.stage.label}</span>
              </span>
            </Link>

            {Object.entries(grouped).map(([type, items]) => (
              <div className="rail-group" key={type}>
                <div className="eyebrow" style={{ padding: '0 var(--s-3) var(--s-2)' }}>
                  {TYPE_LABEL[type] || titleCase(type)} · {items.length}
                </div>
                {items.slice(0, 8).map((item) => (
                  <Link
                    key={`${item.type}-${item.id}`}
                    to={item.deep_link}
                    className="rail-link"
                    state={{ from: location.pathname + location.search }}
                  >
                    <span className="rail-glyph"><Icon name={item.type} size={14} /></span>
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="small truncate" style={{ display: 'block' }}>{item.title}</span>
                      <span className="tiny faint truncate" style={{ display: 'block' }}>{item.subtitle}</span>
                    </span>
                  </Link>
                ))}
                {items.length > 8 && (
                  <div className="tiny faint" style={{ padding: '4px var(--s-3)' }}>
                    +{items.length - 8} more
                  </div>
                )}
              </div>
            ))}

            {data.related.length === 0 && (
              <p className="small muted" style={{ padding: 'var(--s-3)' }}>
                Nothing else links to this yet.
              </p>
            )}
          </>
        )}
      </div>
    </Card>
  )
}

/** "You came from X" — the other half of not losing your place. Deep links
 *  opened cold simply don't render it, rather than inventing a false trail. */
export function BackLink({ fallback, fallbackLabel = 'Back' }) {
  const location = useLocation()
  const from = location.state?.from
  if (!from && !fallback) return null
  return (
    <Link to={from || fallback} className="btn ghost sm">
      <Icon name="back" size={14} />
      {from ? 'Back' : fallbackLabel}
    </Link>
  )
}
