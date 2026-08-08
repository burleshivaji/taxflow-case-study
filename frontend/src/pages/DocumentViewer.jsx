/**
 * Document viewer — the other end of the traceability link (challenges 01 + 04).
 *
 * Reachable by deep link: /returns/12/documents/88?page=2&highlight=451&field=77
 * A cold-loaded URL scrolls to the right page, highlights the right region and
 * still knows which return line sent you there. That is the difference between
 * a link you can share and a link that only works if you clicked your way in.
 */
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { post } from '../api/client'
import { useApi } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import ContextRail, { BackLink } from '../components/ContextRail'
import { Card, CardHead, Chip, ErrorBlock, LoadingBlock, useToast } from '../components/ui'
import { Confidence } from '../components/AI'
import { money, relative, shortDate, titleCase } from '../utils/format'
import { useReturn } from './ReturnLayout'
import { DocIcon, Icon } from '../components/icons'

export default function DocumentViewer() {
  const { documentId } = useParams()
  const { ret } = useReturn()
  const { can, isFirm } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const { data, loading, error, reload } = useApi(`/documents/${documentId}`, { deps: [documentId] })
  const [busy, setBusy] = useState(false)
  const pageRefs = useRef({})

  const activePage = Number(params.get('page') || 1)
  const activeHighlight = Number(params.get('highlight')) || null
  const fromField = Number(params.get('field')) || null

  // Deep link honoured after render: scroll the requested page into view.
  useEffect(() => {
    if (!data) return
    const el = pageRefs.current[activePage]
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [data, activePage, activeHighlight])

  if (loading) return <LoadingBlock rows={8} />
  if (error) return <ErrorBlock error={error} onRetry={reload} />
  if (!data) return null

  const feeds = data.feeds_into || []
  // The lines this document produced that a person still has to settle. Empty
  // means the document has been checked, because there is nothing left in it.
  const openFeeds = feeds.filter((f) =>
    ['ai_suggested', 'needs_approval', 'disputed'].includes(f.state),
  )

  // A firm administrator can see that a document exists and how it's been
  // processed, but not read it. The server sends no page text at all.
  if (data.locked) {
    return (
      <div className="page stack gap-4" style={{ maxWidth: 780 }}>
        <Card>
          <div className="card-body">
            <div className="row gap-3" style={{ alignItems: 'flex-start' }}>
              <DocIcon docType={data.doc_type} size={22} />
              <div className="grow" style={{ minWidth: 0 }}>
                <h2 style={{ fontSize: 'var(--t-lg)' }}>{data.name}</h2>
                <p className="small muted" style={{ marginTop: 4 }}>
                  {data.doc_type} · {data.issuer} · {data.page_count} page
                  {data.page_count === 1 ? '' : 's'} · uploaded {relative(data.uploaded_at)}
                  {data.uploaded_by ? ` by ${data.uploaded_by.name}` : ''}
                </p>
              </div>
              <Chip tone="neutral" icon="locked">Locked</Chip>
            </div>

            <div className="banner" style={{ marginTop: 'var(--s-4)' }}>
              <Icon name="locked" size={16} />
              <div>
                <div className="strong">{data.locked_reason}</div>
                <div className="small muted" style={{ marginTop: 4 }}>
                  You can see that it arrived and whether it's been processed. Reading it is for the
                  preparer and reviewer working this return.
                </div>
              </div>
            </div>
          </div>
          <div className="card-foot">
            <Link to={`/returns/${ret.id}/documents`} className="btn sm">
              <Icon name="back" size={13} /> All documents
            </Link>
          </div>
        </Card>
      </div>
    )
  }

  const highlightsFor = (pageNumber) =>
    (data.feeds_into || []).filter((f) => f.page_number === pageNumber)

  const reextract = async () => {
    setBusy(true)
    try {
      const res = await post(`/ai/documents/${data.id}/reextract`, {})
      toast(`Re-ran extraction — confidence now ${Math.round(res.document.ocr_confidence * 100)}% (simulated).`)
      reload()
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="split rail">
      <div className="stack gap-4">
        <Card>
          <div className="card-body">
            <div className="row spread gap-3 wrap" style={{ alignItems: 'flex-start' }}>
              <div className="row gap-3" style={{ minWidth: 0 }}>
                <DocIcon docType={data.doc_type} size={16} />
                <div style={{ minWidth: 0 }}>
                  <h2 style={{ fontSize: 'var(--t-lg)' }} className="truncate">{data.name}</h2>
                  <div className="row gap-3 wrap small muted" style={{ marginTop: 3 }}>
                    <span>{data.doc_type}</span>
                    <span>{data.issuer}</span>
                    <span>{data.page_count} page{data.page_count === 1 ? '' : 's'}</span>
                    <span>Uploaded {relative(data.uploaded_at)}{data.uploaded_by ? ` by ${data.uploaded_by.name}` : ''}</span>
                  </div>
                </div>
              </div>
              <div className="row gap-2 wrap">
                <BackLink fallback={`/returns/${ret.id}/documents`} fallbackLabel="All documents" />
                {fromField && (
                  <Link to={`/returns/${ret.id}/review?field=${fromField}`} className="btn sm">
                    Back to the return line
                  </Link>
                )}
                {isFirm && can('verify_value') && (
                  <button className="btn sm ai" onClick={reextract} disabled={busy}>
                    {busy ? 'Running…' : 'Re-run extraction'}
                  </button>
                )}
              </div>
            </div>

            <div className="row gap-2 wrap" style={{ marginTop: 'var(--s-4)' }}>
              <span className="tip" data-tip={data.status_meaning}>
                <Chip tone={data.status_tone}>{data.status_label}</Chip>
              </span>
              {isFirm && data.ocr_confidence != null && (
                <span className="row gap-2">
                  <span className="tiny faint">Read at</span>
                  <Confidence value={data.ocr_confidence} band={data.confidence_band} label />
                </span>
              )}
              {(data.tags || []).map((t) => (
                <Chip key={t} tone={t === 'possible duplicate' ? 'danger' : 'neutral'}>{t}</Chip>
              ))}
            </div>

            {/* A document isn't checked separately from its numbers — checking
                it *is* settling them. So this points at the work rather than
                offering a button that would let the two disagree. */}
            {data.status === 'needs_checking' && isFirm && (
              <div className="banner warn" style={{ marginTop: 'var(--s-4)' }}>
                <Icon name="warning" size={16} />
                <div className="grow">
                  <div className="strong">This document hasn’t been checked yet</div>
                  <div className="small" style={{ marginTop: 3 }}>
                    <span className="strong">
                      {openFeeds.length} of {feeds.length} figure{feeds.length === 1 ? '' : 's'}
                    </span>{' '}
                    it produced {openFeeds.length === 1 ? 'is' : 'are'} still waiting on a person.
                    Compare {openFeeds.length === 1 ? 'it' : 'them'} against the pages below, then
                    settle {openFeeds.length === 1 ? 'it' : 'them'} on the return.
                  </div>
                </div>
                {openFeeds.length > 0 && can('verify_value') && (
                  <Link to={openFeeds[0].deep_link} className="btn primary">
                    <Icon name="verified" size={14} />
                    Go to the figures
                  </Link>
                )}
              </div>
            )}

            {/* Nothing was read off this. Say so plainly and ask for nothing —
                a prior year return is reference material, not a chore. */}
            {data.status === 'nothing_extracted' && isFirm && (
              <div className="banner" style={{ marginTop: 'var(--s-4)' }}>
                <Icon name="info" size={16} />
                <div className="small">
                  No figure on the return comes from this document. It’s here for reference, so
                  there’s nothing to check against it.
                </div>
              </div>
            )}

            {data.status === 'checked' && (
              <div className="banner ok" style={{ marginTop: 'var(--s-4)' }}>
                <Icon name="verified" size={16} />
                <div className="small">
                  Checked — all {feeds.length} figure{feeds.length === 1 ? '' : 's'} traced to this
                  document {feeds.length === 1 ? 'has' : 'have'} been settled against it.
                </div>
              </div>
            )}

            {data.status === 'unreadable' && (
              <div className="banner warn" style={{ marginTop: 'var(--s-4)' }}>
                <Icon name="warning" size={16} />
                <div className="grow small">
                  <span className="strong">This scan wasn’t clean enough to trust.</span> Read the
                  figures off the original yourself, or ask the client for a better copy.
                </div>
              </div>
            )}

            {data.tags?.includes('possible duplicate') && (
              <div className="banner danger" style={{ marginTop: 'var(--s-3)' }}>
                <Icon name="warning" size={16} />
                <div className="small">
                  <span className="strong">Flagged as a possible duplicate.</span> Another document on this
                  return carries the same employer identification number and Box 1 amount. Check the control
                  number before discarding either copy.
                  <Link to={`/returns/${ret.id}/ai`} style={{ marginLeft: 6 }}>See the AI finding</Link>
                </div>
              </div>
            )}
          </div>

          {/* --- page navigator ------------------------------------------ */}
          {data.page_count > 1 && (
            <div className="card-body tight row gap-2 wrap" style={{ borderTop: '1px solid var(--border)' }}>
              <span className="tiny faint" style={{ marginRight: 4 }}>Jump to page:</span>
              {data.pages.map((p) => (
                <button
                  key={p.page_number}
                  className="filter-chip"
                  aria-pressed={activePage === p.page_number}
                  onClick={() => {
                    const next = new URLSearchParams(params)
                    next.set('page', String(p.page_number))
                    setParams(next, { replace: true })
                  }}
                >
                  {p.page_number}
                  {highlightsFor(p.page_number).length > 0 && (
                    <span className="n">{highlightsFor(p.page_number).length}</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* --- the pages ------------------------------------------------ */}
          <div className="card-body" style={{ padding: 'var(--s-3)' }}>
            <div className="doc-viewport">
              {data.pages.map((p) => (
                <div
                  className="doc-page"
                  key={p.page_number}
                  ref={(el) => (pageRefs.current[p.page_number] = el)}
                >
                  <span className="doc-page-num">Page {p.page_number} of {data.page_count}</span>
                  {p.ocr_text}

                  {highlightsFor(p.page_number).map((h) => (
                    <Link
                      key={h.source_id}
                      to={`/returns/${ret.id}/review?field=${h.field_id}`}
                      className={`doc-highlight${activeHighlight === h.source_id ? ' active' : ''}`}
                      style={{
                        left: `${h.bbox.x}%`,
                        top: `${h.bbox.y}%`,
                        width: `${h.bbox.w}%`,
                        height: `${h.bbox.h}%`,
                        pointerEvents: 'auto',
                      }}
                      title={`${h.extracted_label} → ${h.line_ref} ${h.label}`}
                    >
                      <span className="tagline">{h.line_ref}</span>
                    </Link>
                  ))}
                </div>
              ))}
            </div>
            <p className="tiny faint" style={{ marginTop: 'var(--s-2)', display: 'flex', gap: 6 }}>
              <span aria-hidden>◐</span>
              Simulated page render with a synthetic OCR text layer. Highlight rectangles come from the
              extractor's stored bounding boxes — the same field the real pipeline would populate.
            </p>
          </div>
        </Card>
      </div>

      {/* --- side: what this document feeds + connections ----------------- */}
      <div className="stack gap-4 sticky-pane">
        <Card>
          <CardHead
            title="What this document feeds"
            sub={`${data.feeds_into?.length || 0} return line${data.feeds_into?.length === 1 ? '' : 's'}`}
          />
          <div className="card-body" style={{ padding: 'var(--s-2)' }}>
            {(data.feeds_into || []).length === 0 ? (
              <p className="small muted" style={{ padding: 'var(--s-3)' }}>
                Nothing on the return draws from this document yet.
              </p>
            ) : (
              data.feeds_into.map((f) => (
                <Link
                  key={f.source_id}
                  to={`/returns/${ret.id}/review?field=${f.field_id}`}
                  className="rail-link"
                  onMouseEnter={() => {
                    const next = new URLSearchParams(params)
                    next.set('page', String(f.page_number))
                    next.set('highlight', String(f.source_id))
                    setParams(next, { replace: true })
                  }}
                >
                  <span className="rail-glyph" aria-hidden>#</span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="small strong truncate" style={{ display: 'block' }}>
                      {f.line_ref} · {f.label}
                    </span>
                    <span className="tiny faint">
                      {f.extracted_label} → {f.extracted_raw_value}
                      {f.contribution != null && ` · contributes ${money(f.contribution)}`}
                    </span>
                  </span>
                  <Confidence value={f.confidence} showNumber={false} />
                </Link>
              ))
            )}
          </div>
          {(data.feeds_into || []).length > 0 && (
            <div className="card-foot tiny faint">
              Hover a line to highlight its region on the page.
            </div>
          )}
        </Card>

        <ContextRail objectType="document" objectId={data.id} />

        <Card>
          <CardHead title="File details" />
          <div className="card-body stack gap-2 small">
            <div className="row spread"><span className="muted">Tax year</span><span className="strong">{data.tax_year}</span></div>
            <div className="row spread"><span className="muted">Pages</span><span className="strong num">{data.page_count}</span></div>
            <div className="row spread"><span className="muted">Size</span><span className="strong num">{Math.round(data.size_kb / 10) / 100} MB</span></div>
            <div className="row spread"><span className="muted">Uploaded</span><span className="strong">{shortDate(data.uploaded_at)}</span></div>
            <div className="row spread"><span className="muted">Source</span><span className="strong">{titleCase(data.source)}</span></div>
          </div>
        </Card>
      </div>
    </div>
  )
}
