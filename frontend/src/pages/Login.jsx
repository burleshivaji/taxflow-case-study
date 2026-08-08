import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { get } from '../api/client'
import { useAuth } from '../state/AuthContext'
import { Card, Chip } from '../components/ui'
import { Icon } from '../components/icons'

export default function Login() {
  const { user, login } = useAuth()
  const [personas, setPersonas] = useState([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('demo1234')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    get('/auth/demo-users').then(setPersonas).catch(() => setPersonas([]))
  }, [])

  if (user) return <Navigate to={location.state?.from || '/'} replace />

  const submit = async (e, overrideEmail) => {
    e?.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const u = await login(overrideEmail || email, password)
      navigate(!u.has_completed_onboarding && u.side === 'client' ? '/onboarding' : u.home, { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const firm = personas.filter((p) => p.side === 'firm')
  const clients = personas.filter((p) => p.side === 'client')

  return (
    <div className="auth-wrap">
      <aside className="auth-side">
        <div className="row gap-3">
          <span className="logo-mark" style={{ background: 'rgba(255,255,255,.18)' }} aria-hidden>TF</span>
          <span className="logo-word" style={{ fontSize: 'var(--t-lg)' }}>TaxFlow</span>
        </div>

        <div>
          <h1>Every number on the return, traced to its source.</h1>
          <p className="lede">
            One workspace for taxpayers and their tax team, with AI that shows its evidence.
          </p>

          <div className="auth-points">
            {[
              ['evidence', 'Click any figure to see the document, page and region it came from'],
              ['ai_suggested', 'AI suggests; you decide. Nothing changes until you approve it'],
              ['thread', 'Questions attach to the document or line they’re about'],
              ['permissions', 'Each role sees exactly what it should — and nothing more'],
            ].map(([icon, t]) => (
              <div className="auth-point" key={t}>
                <Icon name={icon} size={17} />
                <span>{t}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="small" style={{ opacity: 0.75 }}>
          Prototype · AI and OCR are simulated · No real taxpayer data
        </p>
      </aside>

      <main className="auth-main">
        <div className="auth-card stack gap-5">
          <div>
            <h2>Sign in</h2>
            <p className="muted" style={{ marginTop: 4 }}>
              Choose an account to explore the product from that role.
            </p>
          </div>

          <Card>
            <div className="card-body stack gap-4">
              <form onSubmit={submit} className="stack gap-4">
                <div>
                  <label className="field-label" htmlFor="email">Email</label>
                  <input
                    id="email"
                    className="input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="username"
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="password">Password</label>
                  <input
                    id="password"
                    className="input"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <p className="tiny faint" style={{ marginTop: 6 }}>
                    Every demo account uses <span className="num">demo1234</span>.
                  </p>
                </div>

                {error && (
                  <div className="banner danger">
                    <Icon name="error" size={15} />
                    <span className="small">{error}</span>
                  </div>
                )}

                <button className="btn primary lg block" disabled={busy || !email}>
                  {busy ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            </div>
          </Card>

          <div className="stack gap-3">
            <div className="eyebrow">Firm staff</div>
            {firm.map((p) => (
              <Persona key={p.email} p={p} onPick={() => submit(null, p.email)} busy={busy} />
            ))}

            <div className="eyebrow" style={{ marginTop: 'var(--s-3)' }}>Clients</div>
            {clients.map((p) => (
              <Persona key={p.email} p={p} onPick={() => submit(null, p.email)} busy={busy} />
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}

function Persona({ p, onPick, busy }) {
  return (
    <button className="persona" onClick={onPick} disabled={busy}>
      <span
        className="avatar lg"
        style={{ background: p.side === 'firm' ? 'var(--brand)' : 'var(--ai)' }}
        aria-hidden
      >
        {p.name.split(' ').map((x) => x[0]).slice(0, 2).join('')}
      </span>
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="row gap-2 wrap">
          <span className="strong">{p.name}</span>
          {p.roles.length > 1 && <Chip tone="ai">{p.roles.length} roles</Chip>}
        </span>
        <span className="small muted truncate" style={{ display: 'block' }}>{p.title}</span>
        <span className="tiny faint" style={{ display: 'block', marginTop: 2 }}>{p.blurb}</span>
      </span>
      <Icon name="chevronRight" size={15} className="faint" />
    </button>
  )
}
