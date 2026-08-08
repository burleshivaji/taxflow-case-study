/**
 * The interaction system, documented in-product (challenge 08).
 *
 * A design system that lives in a separate document is a design system that
 * drifts. This page renders the real components against the real API metadata,
 * so if the rules change, this page changes with them. It doubles as the
 * honesty page: what is genuinely wired up versus simulated.
 */
import { Link } from 'react-router-dom'
import { useApi } from '../state/useApi'
import { useCrumbs } from '../components/Shell'
import { Card, CardHead, Chip } from '../components/ui'
import { AffordanceLegend } from '../components/Affordance'
import { Confidence } from '../components/AI'
import { Icon } from '../components/icons'

export default function SystemPage() {
  const { data: fieldStates } = useApi('/meta/field-states')
  const { data: stages } = useApi('/meta/stages')
  const { data: bands } = useApi('/meta/confidence-bands')
  useCrumbs([{ label: 'Interaction system' }], [])

  return (
    <div className="page stack gap-5" style={{ maxWidth: 1080 }}>
      <header className="page-head">
        <div className="page-title-group">
          <h1>Interaction system</h1>
          <p className="page-sub">
            The visual language every screen shares, rendered from the same API metadata the
            product uses at runtime.
          </p>
        </div>
      </header>

      {/* --- affordances -------------------------------------------------- */}
      <Card>
        <CardHead
          title="Clickable vs. editable"
          sub="Underline encodes origin · colour encodes state · cursor encodes consequence"
        />
        <div className="card-body">
          <p className="small muted" style={{ marginBottom: 'var(--s-4)', maxWidth: '70ch' }}>
            A tax return puts AI guesses, human entries, derived totals and frozen filings side by
            side in the same column of numbers. The only way that stays legible is if the difference
            is carried by the value itself, not by a legend somewhere else on the page. One component
            renders all of them.
          </p>
          <AffordanceLegend states={fieldStates} />
        </div>
        <div className="card-foot small muted">
          Nothing immutable is silently inert — hovering a locked or calculated value states why it
          can't be edited, and calculated values open their formula instead of doing nothing.
        </div>
      </Card>

      {/* --- status ------------------------------------------------------- */}
      <Card>
        <CardHead
          title="Return status"
          sub="Eight stages, defined once, with both audiences' wording attached"
        />
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>#</th>
                <th>Staff sees</th>
                <th>Client sees</th>
                <th className="hide-sm">What it actually means</th>
                <th>Ball is with</th>
              </tr>
            </thead>
            <tbody>
              {(stages || []).map((s) => (
                <tr key={s.key}>
                  <td className="num faint">{s.order}</td>
                  <td className="small strong">{s.staff_label}</td>
                  <td className="small">{s.client_label}</td>
                  <td className="hide-sm small muted">{s.meaning}</td>
                  <td>
                    <Chip tone={s.owner_side === 'client' ? 'warn' : s.owner_side === 'firm' ? 'brand' : 'ok'}>
                      {s.owner_side === 'none' ? 'Nobody' : s.owner_side}
                    </Chip>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card-foot small muted">
          Both audiences render off this one table, so "In review" and "Quality review" are provably
          the same state. Every stage also names its next action, which is what makes a status label
          actionable rather than decorative.
        </div>
      </Card>

      {/* --- confidence --------------------------------------------------- */}
      <Card>
        <CardHead title="Confidence" sub="Three bands, each with a stated instruction" />
        <div className="card-body grid grid-3">
          {(bands || []).map((b) => (
            <div key={b.key} className="card card-pad">
              <Confidence value={b.key === 'high' ? 0.95 : b.key === 'medium' ? 0.82 : 0.61} band={b.key} label />
              <p className="small muted" style={{ marginTop: 'var(--s-3)' }}>{b.guidance}</p>
            </div>
          ))}
        </div>
        <div className="card-foot small muted">
          A raw percentage tells a preparer nothing about what to do. The band does, and the number
          stays available for anyone who wants it.
        </div>
      </Card>

      {/* --- prioritisation ----------------------------------------------- */}
      <Card>
        <CardHead title="How urgency is calculated" sub="Real logic over the mock dataset" />
        <div className="card-body">
          <p className="small muted" style={{ maxWidth: '70ch' }}>
            The dashboard's ranking is computed server-side from signals gathered per return, then
            shipped with the reasons that produced the score. Every urgency badge in the product can
            explain itself on hover — a prioritised list that won't say why is just an opinion.
          </p>
          <div className="grid grid-2" style={{ marginTop: 'var(--s-4)' }}>
            {[
              ['Deadline pressure', 'Overdue days, then <3 days, <7 days, <14 days — the dominant term.'],
              ['Ball in your court', 'A stage whose owner is your side of the house outranks one that isn’t.'],
              ['Blockers', 'Each blocking item adds weight; blocked work is worse than late work.'],
              ['Ageing', 'A client request unanswered for weeks climbs on its own.'],
              ['AI backlog', 'Unverified low-confidence values on a return raise it for firm staff.'],
              ['Engagement shape', 'Complex returns and premium clients get a small, explicit nudge.'],
            ].map(([t, d]) => (
              <div key={t}>
                <div className="strong small">{t}</div>
                <div className="tiny muted" style={{ marginTop: 2 }}>{d}</div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* --- honesty ------------------------------------------------------ */}
      <Card style={{ borderLeft: '3px solid var(--ai)' }}>
        <CardHead title="Real vs. simulated" sub="What's genuinely wired up in this prototype" />
        <div className="card-body grid grid-2">
          <div>
            <div className="eyebrow" style={{ marginBottom: 'var(--s-3)' }}>Really implemented</div>
            <ul className="stack gap-2">
              {[
                'JWT auth with OAuth2 password flow and role-scoped tokens',
                'PostgreSQL + SQLAlchemy schema, seeded on first boot',
                'Row-level scoping — a client literally cannot fetch another client’s return',
                'Traceability graph: field → contributions → document → page → region',
                'Prioritisation ranking and its explanations',
                'Internal vs. client-visible message filtering, server-side',
                'Approval, verification and correction workflows with an audit log',
                'Search, faceted filtering and pagination over ~500 documents',
              ].map((t) => (
                <li key={t} className="small row gap-2">
                  <Icon name="verified" size={14} style={{ color: 'var(--ok)' }} />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="eyebrow" style={{ marginBottom: 'var(--s-3)' }}>Simulated on purpose</div>
            <ul className="stack gap-2">
              {[
                'OCR — documents are synthetic text, not parsed files',
                'The extraction model — a deterministic stub returning a realistic shape',
                'Confidence scores — fabricated, but derived from document quality signals',
                'AI recommendations and warnings — templates filled with the return’s real numbers',
                'Bounding boxes — stored and rendered for real, but not produced by a vision model',
                'Email, e-signature and IRS transmission',
              ].map((t) => (
                <li key={t} className="small row gap-2">
                  <span style={{ color: 'var(--ai)' }} aria-hidden>◐</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="card-foot small muted">
          The seams are deliberate: swapping the stub in <span className="num">app/services/ai_mock.py</span> for a real
          pipeline that returns the same dataclasses would require no UI changes at all.
          <Link to="/permissions" style={{ marginLeft: 6 }}>See the role model</Link>
        </div>
      </Card>
    </div>
  )
}
