/**
 * Source-document traceability (challenge 01) — the core review surface.
 *
 * The interaction model: the return is on the left, the evidence is on the
 * right, and selecting any line pulls its source document into view with the
 * exact region highlighted. A CPA never has to leave the page to answer "where
 * did this number come from?", which is the only way traceability actually gets
 * used rather than admired.
 *
 * Four things the chain has to show, and all four are rendered:
 *   the field · the extracted value · the document + page · the transformation
 * Plus a reconciliation check, because a sum that doesn't add up to its parts is
 * the failure this screen exists to catch.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { get, patch, post, qs } from '../api/client'
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { Card, CardHead, Chip, Disclosure, Empty, ErrorBlock, LoadingBlock, useToast } from '../components/ui'
import { AffordanceLegend, FieldValue, StateChip } from '../components/Affordance'
import { Confidence } from '../components/AI'
import { StaffValueActions, ValueHistory } from '../components/ValueActions'
import { money, relative } from '../utils/format'
import { useReturn } from './ReturnLayout'
import { Icon } from '../components/icons'

// Clients get the same filters in their own vocabulary — "AI suggested" and
// "Locked" are firm concepts, "still being checked" is what it means to them.
const CLIENT_FILTERS = [
  ['', 'All figures'],
  ['attention', 'Being checked'],
  ['verified', 'Confirmed'],
]

const VIEW_FILTERS = [
  ['', 'All lines'],
  ['attention', 'Needs attention'],
  ['ai_suggested', 'AI suggested'],
  ['verified', 'Verified'],
  ['locked', 'Locked'],
]

export default function ReviewWorkspace() {
  const { ret, reloadReturn } = useReturn()
  const { isFirm } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [view, setView] = useState('')
  const [collapsed, setCollapsed] = useState({})

  const selectedId = Number(params.get('field')) || null

  const path = useMemo(
    () =>
      `/returns/${ret.id}/fields${qs({
        q,
        needs_attention: view === 'attention' || undefined,
        state: view && view !== 'attention' ? [view] : undefined,
      })}`,
    [ret.id, q, view],
  )
  const { data, loading, error, reload } = useApi(path, { deps: [path] })

  const select = (field) => {
    const next = new URLSearchParams(params)
    next.set('field', field.id)
    setParams(next, { replace: true })
  }

  // Auto-select the first line that needs a human, so opening the screen cold
  // lands on work rather than on an empty right-hand pane.
  useEffect(() => {
    if (!data || selectedId) return
    const candidate =
      data.items.find((f) => f.state === 'needs_approval') ||
      data.items.find((f) => f.state === 'ai_suggested') ||
      data.items[0]
    if (candidate) select(candidate)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data])

  const saveField = async (field, value) => {
    try {
      await patch(`/fields/${field.id}`, { value })
      toast('Value updated — flagged for approval.')
      reload()
      reloadReturn()
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  const verifyField = async (field) => {
    try {
      await post(`/fields/${field.id}/verify`, {})
      toast(`${field.line_ref} verified against its source.`)
      reload()
      reloadReturn()
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  if (error) return <ErrorBlock error={error} onRetry={reload} />

  const s = data?.summary

  return (
    <div className="split">
      {/* ------------------------------------------------ left: the return */}
      <div className="stack gap-4">
        <Card>
          <div className="card-body" style={{ paddingBottom: 'var(--s-3)' }}>
            <div className="row spread gap-3 wrap">
              <div>
                <h3>{isFirm ? 'Return lines' : 'Your figures'}</h3>
                <p className="small muted">
                  {isFirm
                    ? 'Click any value to trace it back to its source document.'
                    : 'Click a figure to see the document it came from.'}
                </p>
              </div>
              {s && (
                <div className="row gap-2 wrap">
                  {isFirm ? (
                    <>
                      <Chip tone="ok">{s.verified} verified</Chip>
                      {s.needs_approval > 0 && <Chip tone="warn">{s.needs_approval} to approve</Chip>}
                    </>
                  ) : (
                    s.needs_approval > 0 && <Chip tone="warn">{s.needs_approval} we’re still checking</Chip>
                  )}
                </div>
              )}
            </div>

            <div className="row gap-3 wrap" style={{ marginTop: 'var(--s-4)' }}>
              <div className="search-anchor" style={{ maxWidth: 260, minWidth: 172 }}>
                <Icon name="search" size={15} className="search-glyph" />
                <input
                  className="search-input"
                  placeholder="Find a line…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Search return lines"
                />
              </div>
              <div className="segmented">
                {(isFirm ? VIEW_FILTERS : CLIENT_FILTERS).map(([v, l]) => (
                  <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{l}</button>
                ))}
              </div>
            </div>
          </div>

          {loading && <LoadingBlock rows={7} />}

          {data && data.sections.length === 0 && (
            <Empty icon="search" title="No lines match" hint="Try a different filter or search term." />
          )}

          {data?.sections.map((section) => {
            const isCollapsed = collapsed[section.name]
            return (
              <div key={section.name}>
                {/* Progressive disclosure at the section level: a 1040 with 40
                    lines is navigable; the same 40 lines flat are not. */}
                <button
                  className="list-row"
                  style={{ width: '100%', background: 'var(--surface-2)', border: 'none', textAlign: 'left' }}
                  onClick={() => setCollapsed((c) => ({ ...c, [section.name]: !c[section.name] }))}
                  aria-expanded={!isCollapsed}
                >
                  <Icon name="chevronRight" size={13} className="caret" style={{ transform: isCollapsed ? 'none' : 'rotate(90deg)', transition: 'transform 120ms' }} />
                  <span className="strong small grow">{section.name}</span>
                  {section.unverified > 0 && <Chip tone="warn">{section.unverified} unchecked</Chip>}
                  <span className="num small muted">{money(section.total_value, { cents: false })}</span>
                </button>

                {!isCollapsed &&
                  section.items.map((f) => (
                    <div
                      key={f.id}
                      className={`list-row clickable${f.id === selectedId ? ' selected' : ''}`}
                      onClick={() => select(f)}
                    >
                      <div className="grow" style={{ minWidth: 0 }}>
                        <div className="row gap-2 wrap">
                          <span className="num tiny faint" style={{ minWidth: 74 }}>{f.line_ref}</span>
                          <span className="small truncate">{f.label}</span>
                        </div>
                      </div>
                      <div className="row gap-3">
                        {f.confidence != null && <Confidence value={f.confidence} band={f.confidence_band} showNumber={false} />}
                        <FieldValue
                          field={f}
                          onOpen={select}
                          onSave={f.editable ? (v) => saveField(f, v) : undefined}
                          compact
                        />
                      </div>
                    </div>
                  ))}
              </div>
            )
          })}
        </Card>

        <Card>
          <CardHead title="What the styling means" sub="The same language is used on every screen" />
          <div className="card-body">
            <FieldStateLegend />
          </div>
        </Card>
      </div>

      {/* ------------------------------------------- right: the provenance */}
      <div className="sticky-pane">
        <TracePane
          fieldId={selectedId}
          returnId={ret.id}
          isFirm={isFirm}
          onVerify={verifyField}
          onSave={saveField}
          onChanged={reload}
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------------ */
function TracePane({ fieldId, returnId, isFirm, onVerify, onSave, onChanged }) {
  const { data, loading, error, reload } = useApi(fieldId ? `/fields/${fieldId}/trace` : null, {
    skip: !fieldId,
    deps: [fieldId],
  })
  const history = useApi(fieldId ? `/fields/${fieldId}/history` : null, {
    skip: !fieldId,
    deps: [fieldId],
  })
  const [activeSource, setActiveSource] = useState(null)
  const navigate = useNavigate()

  const refreshAll = () => {
    reload()
    history.reload()
    onChanged?.()
  }

  useEffect(() => {
    setActiveSource(data?.contributions?.[0] || null)
  }, [data])

  if (!fieldId) {
    return (
      <Card>
        <Empty icon="back" title="Select a line" hint="Pick any value on the left to see where it came from." />
      </Card>
    )
  }
  if (loading) return <Card><LoadingBlock rows={6} /></Card>
  if (error) return <ErrorBlock error={error} onRetry={reload} />
  if (!data) return null

  const f = data.field

  return (
    <div className="stack gap-4">
      <Card>
        <div className="card-body">
          <div className="row spread gap-3 wrap">
            <div style={{ minWidth: 0 }}>
              <div className="eyebrow">{f.form} · {f.line_ref}</div>
              <h3 style={{ marginTop: 4 }}>{f.label}</h3>
            </div>
            <StateChip state={f.state} label={f.state_label} />
          </div>

          {/* The headline verdict on this value. Once a person has verified
              it their name appears below and the model score is gone — the
              per-document extraction scores further down are a different fact
              and stay. */}
          <div className="value-headline row gap-4 wrap" style={{ marginTop: 'var(--s-4)', alignItems: 'baseline' }}>
            <span className="num" style={{ fontSize: 'var(--t-2xl)', fontWeight: 680 }}>
              {f.display_value || money(f.value)}
            </span>
            {f.confidence != null && <Confidence value={f.confidence} band={f.confidence_band} label />}
          </div>

          <p className="small muted" style={{ marginTop: 'var(--s-2)' }}>{f.state_meaning}</p>

          {f.prior_value != null && f.prior_value !== f.value && (
            <div className="banner" style={{ marginTop: 'var(--s-3)' }}>
              <Icon name="edit" size={14} />
              <span className="small">
                Changed from <span className="num" style={{ textDecoration: 'line-through', opacity: 0.65 }}>{money(f.prior_value)}</span>
              </span>
            </div>
          )}

          {f.verified_by && (
            <div className="banner ok" style={{ marginTop: 'var(--s-3)' }}>
              <Icon name="verified" size={14} />
              <span className="small">Verified by {f.verified_by.name} · {relative(f.verified_at)}</span>
            </div>
          )}

          {f.locked_reason && !f.editable && (
            <div className="banner" style={{ marginTop: 'var(--s-3)' }}>
              <Icon name="locked" size={14} />
              <span className="small">{f.locked_reason}</span>
            </div>
          )}

          {f.state === 'disputed' && f.dispute_note && (
            <div className="banner warn" style={{ marginTop: 'var(--s-3)' }}>
              <Icon name="warning" size={14} />
              <div className="small">
                <span className="strong">The client disputed this: </span>
                {f.dispute_note}
              </div>
            </div>
          )}

          {/* Calculated lines explain themselves rather than being inert. */}
          {f.calc_formula && (
            <div style={{ marginTop: 'var(--s-4)' }}>
              <div className="eyebrow">How it's calculated</div>
              <code className="small" style={{ display: 'block', marginTop: 6, padding: 'var(--s-3)', background: 'var(--calc-soft)', borderRadius: 'var(--r-sm)', color: 'var(--calc)' }}>
                {f.calc_formula}
              </code>
              {f.calc_inputs?.length > 0 && (
                <div className="stack gap-2" style={{ marginTop: 'var(--s-3)' }}>
                  {f.calc_inputs.map((i) => (
                    <Link key={i.field_id} to={`?field=${i.field_id}`} className="row spread gap-3" style={{ color: 'inherit' }}>
                      <span className="small truncate"><span className="num tiny faint">{i.line_ref}</span> {i.label}</span>
                      <span className="num small strong">{money(i.value)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* This whole workspace is firm-only, so there is no client branch. */}
        <div className="card-foot stack gap-3">
          {f.editable && (
            <div className="row spread gap-3 wrap">
              <span className="tiny faint">
                {f.state === 'verified'
                  ? 'Editing this sends it back for review.'
                  : 'Check it against the source document.'}
              </span>
              {/* Clicking the number opens the document it came from —
                  which is what anyone reading a figure on a tax return
                  actually wants. Editing gets the one button. */}
              <FieldValue
                field={f}
                onOpen={activeSource ? () => navigate(activeSource.deep_link) : undefined}
                // Refresh the trace too, not just the list behind it, or
                // the pane you edited in keeps the old number.
                onSave={async (v) => {
                  await onSave(f, v)
                  refreshAll()
                }}
                compact
                withEditButton
              />
            </div>
          )}
          <StaffValueActions field={f} onDone={refreshAll} />
        </div>
      </Card>

      {/* --- the chain ------------------------------------------------- */}
      <Card>
        <CardHead
          title="Where this number came from"
          sub={`${data.contributions.length} source contribution${data.contributions.length === 1 ? '' : 's'}`}
          action={
            data.reconciles === true ? <Chip tone="ok" icon="verified">Reconciles</Chip>
            : data.reconciles === false ? <Chip tone="critical">Doesn't reconcile</Chip>
            : null
          }
        />
        <div className="card-body">
          <div className="chain">
            {data.chain.map((step, i) => (
              <div className="chain-step" key={i}>
                <span className="chain-dot" aria-hidden>{i + 1}</span>
                <div>
                  <div className="small strong">{step.step}</div>
                  <div className="tiny muted">{step.detail}</div>
                </div>
              </div>
            ))}
          </div>

          {data.contributions.length === 0 ? (
            <div className="banner warn" style={{ marginTop: 'var(--s-4)' }}>
              <Icon name="warning" size={16} />
              <span className="small">No source document is linked to this line. It was entered manually or derived.</span>
            </div>
          ) : (
            <div className="stack gap-2" style={{ marginTop: 'var(--s-4)' }}>
              {data.contributions.map((c) => (
                <button
                  key={c.id}
                  className={`list-row clickable${activeSource?.id === c.id ? ' selected' : ''}`}
                  style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 'var(--r-sm)', textAlign: 'left', background: activeSource?.id === c.id ? 'var(--brand-soft)' : 'var(--surface)' }}
                  onClick={() => setActiveSource(c)}
                >
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="small strong truncate" style={{ display: 'block' }}>{c.document.name}</span>
                    <span className="tiny faint">
                      {c.document.doc_type} · {c.document.issuer} · page {c.page_number}
                    </span>
                    <span className="tiny" style={{ display: 'block', marginTop: 4, color: 'var(--ink-2)' }}>
                      {c.extracted_label}: <span className="num strong">{c.extracted_raw_value}</span>
                    </span>
                  </span>
                  <span className="stack gap-1" style={{ alignItems: 'flex-end' }}>
                    <Confidence value={c.confidence} band={c.confidence_band} />
                    {c.contribution != null && <span className="num tiny">{money(c.contribution)}</span>}
                  </span>
                </button>
              ))}

              {data.contributions.length > 1 && (
                <div className="row spread gap-3" style={{ padding: 'var(--s-3)', borderTop: '1px dashed var(--border)' }}>
                  <span className="small muted">Sum of {data.contributions.length} sources</span>
                  <span className="num strong">{money(data.contribution_total)}</span>
                </div>
              )}
            </div>
          )}

          {activeSource && (
            <Disclosure label="Transformation applied" defaultOpen count={undefined}>
              <p className="small">{activeSource.transformation || 'Carried across without adjustment.'}</p>
            </Disclosure>
          )}
        </div>
      </Card>

      {/* --- the document itself, in place ------------------------------ */}
      {activeSource && (
        <SourcePreview
          returnId={returnId}
          source={activeSource}
          fieldId={fieldId}
        />
      )}

      {/* --- the whole life of this number ------------------------------ */}
      {history.data?.revisions?.length > 0 && (
        <Card>
          <CardHead
            title="History"
            sub={`${history.data.revisions.length} change${history.data.revisions.length === 1 ? '' : 's'}`}
          />
          <div className="card-body">
            <ValueHistory revisions={history.data.revisions} />
          </div>
        </Card>
      )}
    </div>
  )
}

/* --------------------------------------------------- embedded doc preview */
function SourcePreview({ returnId, source, fieldId }) {
  const [doc, setDoc] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    get(`/documents/${source.document.id}`)
      .then((d) => !cancelled && setDoc(d))
      .catch(() => !cancelled && setDoc(null))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [source.document.id])

  const page = doc?.pages?.find((p) => p.page_number === source.page_number) || doc?.pages?.[0]

  return (
    <Card>
      <CardHead
        title="Source document"
        sub={`${source.document.name} · page ${source.page_number} of ${source.document.page_count}`}
        action={
          <Link
            to={`/returns/${returnId}/documents/${source.document.id}?page=${source.page_number}&highlight=${source.id}&field=${fieldId}`}
            className="btn sm"
          >
            Open full document →
          </Link>
        }
      />
      <div className="card-body" style={{ padding: 'var(--s-3)' }}>
        {loading && <LoadingBlock rows={4} />}
        {page && (
          <div className="doc-viewport" style={{ maxHeight: 420 }}>
            <div className="doc-page" style={{ padding: 'var(--s-6) var(--s-5)' }}>
              <span className="doc-page-num">Page {page.page_number}</span>
              {page.ocr_text}
              {/* The highlight rectangle is stored as page percentages, so it
                  scales with whatever size the page is rendered at. */}
              <span
                className="doc-highlight active"
                style={{
                  left: `${source.bbox.x}%`,
                  top: `${source.bbox.y}%`,
                  width: `${source.bbox.w}%`,
                  height: `${source.bbox.h}%`,
                }}
              >
                <span className="tagline">{source.extracted_raw_value}</span>
              </span>
            </div>
          </div>
        )}
        <p className="tiny faint" style={{ marginTop: 'var(--s-2)', display: 'flex', gap: 6, alignItems: 'center' }}>
          <span aria-hidden>◐</span>
          Simulated document render. Real OCR would place this highlight from the extractor's bounding box — the data shape is identical.
        </p>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------- legend --- */
function FieldStateLegend() {
  const { data } = useApi('/meta/field-states')
  return <AffordanceLegend states={data} />
}
