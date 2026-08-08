/**
 * First-run experience (challenge 03).
 *
 * The ten-second test drove three decisions here:
 *  1. There is exactly one primary button on screen at any moment. A first-time
 *     user shouldn't have to *choose* what to do first.
 *  2. Nothing that isn't needed yet is visible — no navigation, no return
 *     internals, no jargon. The full shell only appears once the checklist is
 *     cleared, so the product grows into view rather than arriving all at once.
 *  3. Every step states how long it takes. "Answer a few questions" is a
 *     commitment of unknown size; "6 minutes" is a decision someone can make.
 */
import { useNavigate } from 'react-router-dom'
import { patch, post } from '../api/client'
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { Card, LoadingBlock } from '../components/ui'
import { Icon } from '../components/icons'

export default function Onboarding() {
  const { user, refresh } = useAuth()
  const { data, loading, setData } = useApi('/onboarding')
  const navigate = useNavigate()

  if (loading) return <LoadingBlock rows={6} />
  if (!data) return null

  const steps = data.steps || []
  const nextIndex = steps.findIndex((s) => s.status === 'todo')
  const done = data.completed
  const pct = data.total ? Math.round((done / data.total) * 100) : 0

  const complete = async (step) => {
    const res = await patch(`/onboarding/${step.id}`, { status: 'done' })
    setData(res)
    if (res.is_complete) await refresh()
  }

  const finish = async () => {
    for (const s of steps.filter((x) => x.status === 'todo')) {
      await patch(`/onboarding/${s.id}`, { status: 'skipped' })
    }
    await refresh()
    navigate('/home')
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'grid', placeItems: 'start center', padding: 'var(--s-8) var(--s-4)' }}>
      <div style={{ width: '100%', maxWidth: 720 }} className="stack gap-6">
        <div className="row gap-3">
          <span className="logo-mark" aria-hidden>TF</span>
          <span className="logo-word">TaxFlow</span>
        </div>

        {/* The single most important sentence on the page. */}
        <div className="hero">
          <div className="eyebrow" style={{ color: 'rgba(255,255,255,.75)' }}>Welcome, {user?.name?.split(' ')[0]}</div>
          <h2 style={{ marginTop: 6 }}>
            {nextIndex === -1 ? "You're all set." : "Let's get your 2025 return started."}
          </h2>
          <p style={{ marginTop: 8, opacity: 0.92, maxWidth: '52ch', lineHeight: 1.55 }}>
            {nextIndex === -1
              ? 'Everything we need to begin is in. Your preparer takes it from here — we’ll message you if anything else comes up.'
              : `Four short steps, about ${data.estimated_minutes_left} minutes in total. You can stop after any of them and pick up later.`}
          </p>

          <div className="row gap-3" style={{ marginTop: 'var(--s-5)' }}>
            {nextIndex === -1 ? (
              <button className="btn primary lg" onClick={finish}>Go to my return</button>
            ) : (
              <button
                className="btn primary lg"
                onClick={() => {
                  const step = steps[nextIndex]
                  complete(step).then(() => navigate(step.cta_route))
                }}
              >
                {steps[nextIndex].cta_label}
              </button>
            )}
            {nextIndex !== -1 && (
              <button className="btn ghost lg" onClick={finish}>Skip for now</button>
            )}
          </div>
        </div>

        <Card>
          <div className="card-head">
            <div>
              <h3>Your checklist</h3>
              <div className="small muted">{done} of {data.total} complete</div>
            </div>
            <div style={{ width: 120 }}>
              <div className="bar"><span style={{ width: `${pct}%` }} className={pct === 100 ? 'ok' : ''} /></div>
            </div>
          </div>

          <div className="card-body stack gap-3">
            {steps.map((s, i) => {
              const state = s.status !== 'todo' ? 'done' : i === nextIndex ? 'current' : ''
              return (
                <div className={`onb-step ${state}`} key={s.id}>
                  <span className="onb-num">{s.status !== 'todo' ? <Icon name="accept" size={13} /> : i + 1}</span>
                  <div className="grow">
                    <div className="row spread gap-3 wrap">
                      <span className="strong">{s.title}</span>
                      <span className="tiny faint nowrap">{s.minutes} min</span>
                    </div>
                    <p className="small muted" style={{ marginTop: 3 }}>{s.description}</p>
                  </div>
                  {/* Only the current step gets an action. Everything else is
                      context, not a competing choice. */}
                  {i === nextIndex && (
                    <button
                      className="btn sm primary"
                      onClick={() => complete(s).then(() => navigate(s.cta_route))}
                    >
                      {s.cta_label}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </Card>

        <Card>
          <div className="card-body">
            <div className="eyebrow">What happens after this</div>
            <ol className="stack gap-3" style={{ marginTop: 'var(--s-3)' }}>
              {[
                ['We read your documents', 'Values are extracted automatically and checked by your preparer.'],
                ['We ask if anything’s unclear', 'You’ll see any questions on your home page — never buried in email.'],
                ['You approve, we file', 'Nothing is submitted until you’ve seen the summary and said yes.'],
              ].map(([t, d], i) => (
                <li key={t} className="row gap-3" style={{ alignItems: 'flex-start' }}>
                  <span className="onb-num" aria-hidden>{i + 1}</span>
                  <span>
                    <span className="strong small" style={{ display: 'block' }}>{t}</span>
                    <span className="small muted">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </Card>

        <p className="tiny faint center">
          You can replay this from your home page at any time — nothing here is one-shot.
        </p>
      </div>
    </div>
  )
}

export async function resetOnboarding() {
  return post('/onboarding/reset', {})
}
