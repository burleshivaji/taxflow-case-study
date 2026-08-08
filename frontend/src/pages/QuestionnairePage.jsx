/**
 * Questionnaire (challenges 03 + 09).
 *
 * Progressive disclosure applied to the least-loved surface in tax software.
 * Sections collapse once complete, help text is one tap away rather than
 * printed under every question, and each answer states what it will trigger —
 * so answering "yes" to the home-office question visibly explains why we're
 * about to ask for square footage.
 */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { patch } from '../api/client'
import { useApi } from '../state/useApi'
import { Bar, Card, CardHead, Chip, Disclosure, Empty, LoadingBlock, useToast } from '../components/ui'
import { Icon } from '../components/icons'
import { useAuth } from '../state/AuthContext'
import { useReturn } from './ReturnLayout'

export default function QuestionnairePage() {
  const { can } = useAuth()
  const canAnswer = can('answer_questionnaire')
  const { ret, reloadReturn } = useReturn()
  const { data, loading, reload } = useApi(`/returns/${ret.id}/questionnaire`, { deps: [ret.id] })
  const [params] = useSearchParams()
  const focusId = Number(params.get('item')) || null
  const toast = useToast()

  if (loading) return <Card><LoadingBlock rows={6} /></Card>
  if (!data) return null
  if (data.total === 0) {
    return <Card><Empty icon="question" title="No questionnaire yet" hint="Your preparer will send questions once your documents are in." /></Card>
  }

  const answer = async (item, value) => {
    await patch(`/questionnaire/${item.id}`, { answer: value })
    toast('Answer saved.')
    reload()
    reloadReturn()
  }

  const pct = Math.round((data.answered / data.total) * 100)

  return (
    <div className="split rail">
      <div className="stack gap-4">
        {data.sections.map((section) => {
          const complete = section.answered === section.total
          return (
            <Card key={section.name}>
              <CardHead
                title={section.name}
                sub={`${section.answered} of ${section.total} answered`}
                action={complete ? <Chip tone="ok" icon="verified">Complete</Chip> : <Chip tone="warn">{section.total - section.answered} left</Chip>}
              />
              <div className="card-body stack gap-4">
                {section.items.map((item) => (
                  <QuestionRow key={item.id} item={item} onAnswer={answer} focused={item.id === focusId} />
                ))}
              </div>
            </Card>
          )
        })}
      </div>

      <div className="stack gap-4 sticky-pane">
        <Card>
          <CardHead title="Progress" />
          <div className="card-body stack gap-3">
            <div className="stat">
              <span className="stat-value">{pct}%</span>
              <span className="stat-label">{data.answered} of {data.total} answered</span>
            </div>
            <Bar value={pct} tone={pct === 100 ? 'ok' : ''} label="Questionnaire progress" />
            <p className="small muted">
              {canAnswer
                ? 'You can stop at any point — answers save as you go, and nothing is lost if you close the page.'
                : 'The client answers these as they go. Chase anything outstanding with a message.'}
            </p>
          </div>
        </Card>

        <Card>
          <CardHead title={canAnswer ? 'Why we ask' : 'Why these matter'} />
          <div className="card-body">
            <p className="small muted">
              {canAnswer
                ? 'Each question maps to a form or a deduction. Answering "no" is just as useful as answering "yes" — it tells your preparer which schedules to leave off, which is what keeps the return short.'
                : 'Each answer decides which schedules belong on the return. Unanswered items are the usual reason a return stalls, so they’re worth chasing early.'}
            </p>
          </div>
        </Card>
      </div>
    </div>
  )
}

function QuestionRow({ item, onAnswer, focused }) {
  const { can } = useAuth()
  const canAnswer = can('answer_questionnaire')
  const [busy, setBusy] = useState(false)
  const answered = item.status === 'answered'

  const pick = async (value) => {
    setBusy(true)
    try {
      await onAnswer(item, value)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      style={{
        padding: 'var(--s-3)',
        borderRadius: 'var(--r-md)',
        border: `1px solid ${focused ? 'var(--brand)' : 'var(--border)'}`,
        background: answered ? 'var(--surface-2)' : 'var(--surface)',
        boxShadow: focused ? 'var(--ring)' : 'none',
      }}
    >
      <div className="row spread gap-3 wrap">
        <span className="strong small grow" style={{ minWidth: 200 }}>{item.question}</span>
        {answered ? <Chip tone="ok" icon="verified">{item.answer}</Chip> : item.required ? <Chip tone="warn">Required</Chip> : <Chip tone="neutral">Optional</Chip>}
      </div>

      {item.help_text && (
        <Disclosure label="Why we're asking">
          <p className="small muted">{item.help_text}</p>
          {item.triggers && (
            <p className="tiny faint">
              If yes, we'll ask you for: <span className="strong">{item.triggers}</span>
            </p>
          )}
        </Disclosure>
      )}

      {canAnswer ? (
        <div className="row gap-2 wrap" style={{ marginTop: 'var(--s-3)' }}>
          {['Yes', 'No', 'Not sure'].map((v) => (
            <button
              key={v}
              className="filter-chip"
              aria-pressed={item.answer === v}
              disabled={busy}
              onClick={() => pick(v)}
            >
              {v}
            </button>
          ))}
          {answered && (
            <span className="tiny faint" style={{ alignSelf: 'center' }}>
              Saved — change it any time
            </span>
          )}
        </div>
      ) : (
        <p className="tiny faint row gap-2" style={{ marginTop: 'var(--s-3)' }}>
          <Icon name="locked" size={12} />
          Only the client can answer this. Ask them in a message instead.
        </p>
      )}
    </div>
  )
}
