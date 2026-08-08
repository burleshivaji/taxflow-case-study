/**
 * Roles & permissions (challenge 05).
 *
 * Permissions are documented in-product rather than discovered by being
 * blocked. The grid is the same data the server authorises against, so it
 * cannot go stale relative to the real rules — and the "you are here" column
 * makes a multi-role user's current context explicit.
 */
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { useCrumbs } from '../components/Shell'
import { Card, CardHead, Chip, LoadingBlock } from '../components/ui'
import { Icon } from '../components/icons'

export default function PermissionsPage() {
  const { user, switchRole } = useAuth()
  const { data: matrix, loading } = useApi('/admin/permission-matrix')
  const { data: roles } = useApi('/meta/roles')
  useCrumbs([{ label: 'Roles & permissions' }], [])

  if (loading) return <LoadingBlock rows={8} />
  if (!matrix) return null

  const mine = user?.active_role

  return (
    <div className="page stack gap-5">
      <header className="page-head">
        <div className="page-title-group">
          <h1>Roles &amp; permissions</h1>
          <p className="page-sub">
            One product, six roles. Each one gets a different surface of the same system — not a
            different system.
          </p>
        </div>
      </header>

      {/* --- your current context ---------------------------------------- */}
      <Card style={{ borderLeft: '3px solid var(--brand)' }}>
        <div className="card-body">
          <div className="eyebrow">You are currently</div>
          <div className="row spread gap-4 wrap" style={{ marginTop: 6 }}>
            <div>
              <h2 style={{ fontSize: 'var(--t-lg)' }}>{user?.active_role_label}</h2>
              <p className="small muted" style={{ marginTop: 2 }}>
                {roles?.find((r) => r.key === mine)?.summary}
              </p>
            </div>
            {user?.roles.length > 1 && (
              <div className="row gap-2 wrap">
                {user.roles.filter((r) => r.key !== mine).map((r) => (
                  <button key={r.key} className="btn sm" onClick={() => switchRole(r.key)}>
                    Switch to {r.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-2" style={{ marginTop: 'var(--s-4)' }}>
            <div>
              <div className="eyebrow" style={{ marginBottom: 6 }}>You can</div>
              <div className="row gap-2 wrap">
                {(user?.capabilities || []).map((c) => (
                  <Chip key={c} tone="ok" icon="verified">{c.replace(/_/g, ' ')}</Chip>
                ))}
              </div>
            </div>
            <div>
              <div className="eyebrow" style={{ marginBottom: 6 }}>You can't</div>
              <div className="row gap-2 wrap">
                {(user?.restrictions || []).map((c) => (
                  <span key={c} className="tip" data-tip={matrix.capabilities.find((x) => x.key === c)?.reason}>
                    <Chip tone="neutral" icon="close">{c.replace(/_/g, ' ')}</Chip>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* --- the multi-role case ------------------------------------------ */}
      {user?.roles.length > 1 && (
        <div className="banner ai">
          <Icon name="people" size={16} />
          <div className="small">
            <span className="strong">You hold {user.roles.length} roles on one account.</span>{' '}
            A firm employee who also files a personal return doesn't get a second login — they get a
            context switch. Switching re-issues your token, so in your personal context the server
            genuinely stops returning firm data. That's why the returns list shrinks to one row.
          </div>
        </div>
      )}

      {/* --- the grid ------------------------------------------------------ */}
      <Card>
        <CardHead title="What every role can do" sub="The same table the API authorises against" />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th style={{ minWidth: 200 }}>Capability</th>
                {matrix.roles.map((r) => (
                  <th key={r.key} className={r.key === mine ? 'center' : 'center'} style={{ color: r.key === mine ? 'var(--brand-ink)' : undefined }}>
                    {r.label}
                    {r.key === mine && <div className="tiny" style={{ textTransform: 'none', letterSpacing: 0 }}>you</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.capabilities.map((c) => (
                <tr key={c.key}>
                  <td>
                    <div className="small strong">{c.label}</div>
                    {c.reason && <div className="tiny faint">{c.reason}</div>}
                  </td>
                  {matrix.roles.map((r) => (
                    <td
                      key={r.key}
                      className="center"
                      style={{ background: r.key === mine ? 'var(--brand-soft)' : undefined }}
                    >
                      {r.grants[c.key] ? (
                        <Icon name="verified" size={15} style={{ color: 'var(--ok)' }} aria-label="allowed" />
                      ) : (
                        <span className="faint" aria-label="not allowed">·</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* --- role summaries ------------------------------------------------ */}
      <div className="grid grid-3">
        {(roles || []).map((r) => (
          <Card key={r.key} className="card-pad" style={{ borderTop: `3px solid ${r.side === 'firm' ? 'var(--brand)' : 'var(--ai)'}` }}>
            <div className="row gap-2 wrap">
              <h4>{r.label}</h4>
              <Chip tone={r.side === 'firm' ? 'brand' : 'ai'}>{r.side}</Chip>
            </div>
            <p className="small muted" style={{ marginTop: 6 }}>{r.summary}</p>
            <div className="tiny faint" style={{ marginTop: 'var(--s-3)' }}>
              Lands on <span className="num">{r.home}</span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}
