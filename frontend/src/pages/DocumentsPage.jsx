/**
 * Document library (challenge 09).
 *
 * The scale test. The seed produces ~500 documents, so this screen has to work
 * by filtering rather than by scrolling: faceted type filters with live counts,
 * a text search across name and issuer, a low-confidence shortcut for triage,
 * and server-side pagination. The summary row up top means you can judge the
 * shape of the corpus before deciding what to open.
 */
import { useMemo } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { qs } from '../api/client'
import { useApi, useDebounced } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { useCrumbs } from '../components/Shell'
import { Card, Chip, Empty, ErrorBlock, LoadingBlock } from '../components/ui'
import { Confidence } from '../components/AI'
import { relative, titleCase } from '../utils/format'
import { useReturn } from './ReturnLayout'
import { DocIcon, Icon } from '../components/icons'

const SOURCE_LABEL = {
  client_upload: 'Client upload',
  client_photo: 'Client photo',
  firm_scan: 'Firm scan',
  bank_connect: 'Bank connection',
}

export default function DocumentsPage({ global = false }) {
  // Called unconditionally: outside a ReturnLayout route the outlet context is
  // simply null, which is exactly the "global" case.
  const scoped = useReturn()
  const ret = global ? null : scoped?.ret
  const { isFirm, can } = useAuth()
  // Extraction confidence is model output: tax staff see it, the firm
  // administrator doesn't.
  const showExtraction = can('view_ai_internals')
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  const q = params.get('q') || ''
  const types = params.getAll('doc_type')
  const lowConf = params.get('low_confidence') === 'true'
  const source = params.get('source') || ''
  const sort = params.get('sort') || 'recent'
  const page = Number(params.get('page') || 1)
  const debouncedQ = useDebounced(q, 280)

  useCrumbs(global ? [{ label: 'Documents' }] : [], [global])

  const path = useMemo(
    () =>
      `/documents${qs({
        q: debouncedQ,
        return_id: ret?.id,
        doc_type: types,
        low_confidence: lowConf || undefined,
        source,
        sort,
        page,
        page_size: 30,
      })}`,
    [debouncedQ, ret?.id, types.join(','), lowConf, source, sort, page],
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

  const facets = Object.entries(data?.facets?.doc_types || {}).sort((a, b) => b[1] - a[1])
  const body = (
    <>
      <Card className="card-pad">
        <div className="stack gap-4">
          <div className="row gap-3 wrap">
            <div className="search-anchor" style={{ maxWidth: 320 }}>
              <Icon name="search" size={15} className="search-glyph" />
              <input
                className="search-input"
                placeholder="Search by name, issuer or type…"
                value={q}
                onChange={(e) => update({ q: e.target.value })}
                aria-label="Search documents"
              />
            </div>
            <select className="select" style={{ width: 170 }} value={sort} onChange={(e) => update({ sort: e.target.value })}>
              <option value="recent">Newest first</option>
              <option value="name">Name</option>
              <option value="type">Type</option>
              {showExtraction && <option value="confidence">Lowest confidence</option>}
            </select>
            {showExtraction && (
              <button
                className="filter-chip"
                aria-pressed={lowConf}
                onClick={() => update({ low_confidence: lowConf ? '' : 'true' })}
              >
                <Icon name="warning" size={13} /> Low extraction confidence
              </button>
            )}
            <select className="select" style={{ width: 170 }} value={source} onChange={(e) => update({ source: e.target.value })}>
              <option value="">Any source</option>
              {Object.entries(SOURCE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>

          {facets.length > 0 && (
            <div className="row gap-2 wrap">
              {facets.map(([type, n]) => (
                <button
                  key={type}
                  className="filter-chip"
                  aria-pressed={types.includes(type)}
                  onClick={() => update({ doc_type: types.includes(type) ? types.filter((t) => t !== type) : [...types, type] })}
                >
                  <DocIcon docType={type} size={16} />
                  {type}
                  <span className="n">{n}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </Card>

      {error && <ErrorBlock error={error} onRetry={reload} />}
      {loading && <Card><LoadingBlock rows={8} /></Card>}

      {data && data.items.length === 0 && (
        <Card>
          <Empty
            icon="document"
            title="No documents match"
            hint={ret ? 'Nothing has been uploaded to this return yet.' : 'Try clearing a filter.'}
          />
        </Card>
      )}

      {data && data.items.length > 0 && (
        <Card>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Document</th>
                  <th className="hide-sm">Type</th>
                  <th className="hide-sm">Source</th>
                  {showExtraction && <th>Extraction</th>}
                  <th className="hide-sm">Status</th>
                  <th className="hide-sm">Uploaded</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((d) => (
                  <tr key={d.id} className="clickable" onClick={() => navigate(d.deep_link)}>
                    <td style={{ minWidth: 220 }}>
                      <div className="row gap-3">
                        <DocIcon docType={d.doc_type} size={16} />
                        <span style={{ minWidth: 0 }}>
                          <span className="strong small truncate" style={{ display: 'block' }}>{d.name}</span>
                          <span className="tiny faint">
                            {d.issuer} · {d.page_count} page{d.page_count === 1 ? '' : 's'} · {Math.round(d.size_kb / 10) / 100} MB
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className="hide-sm"><Chip tone="neutral">{d.doc_type}</Chip></td>
                    <td className="hide-sm small muted">{SOURCE_LABEL[d.source] || titleCase(d.source)}</td>
                    {showExtraction && (
                      <td>
                        {d.ocr_confidence != null ? (
                          <Confidence value={d.ocr_confidence} band={d.confidence_band} />
                        ) : (
                          <span className="tiny faint">—</span>
                        )}
                      </td>
                    )}
                    <td className="hide-sm">
                      <div className="row gap-2 wrap">
                        {/* One status, in words, with what it means on hover. */}
                        <span className="tip" data-tip={d.status_meaning}>
                          <Chip tone={d.status_tone}>{d.status_label}</Chip>
                        </span>
                        {d.tags?.includes('possible duplicate') && <Chip tone="danger">Possible duplicate</Chip>}
                      </div>
                    </td>
                    <td className="hide-sm tiny faint nowrap">{relative(d.uploaded_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card-foot row spread gap-3 wrap">
            <span className="small muted">
              Showing {data.items.length} of {data.total} documents
              {data.pages > 1 && ` · page ${data.page} of ${data.pages}`}
            </span>
            {data.pages > 1 && (
              <div className="row gap-2">
                <button className="btn sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) }, { resetPage: false })}>Previous</button>
                <button className="btn sm" disabled={page >= data.pages} onClick={() => update({ page: String(page + 1) }, { resetPage: false })}>Next</button>
              </div>
            )}
          </div>
        </Card>
      )}
    </>
  )

  if (global) {
    return (
      <div className="page stack gap-4">
        <header className="page-head">
          <div className="page-title-group">
            <h1>Documents</h1>
            <p className="page-sub">
              {data ? `${data.total} documents across every return you can see` : 'Loading…'}
            </p>
          </div>
        </header>
        {body}
      </div>
    )
  }

  return (
    <div className="stack gap-4">
      <div className="row spread gap-3 wrap">
        <div>
          <h2 style={{ fontSize: 'var(--t-lg)' }}>Documents</h2>
          <p className="small muted">Every file attached to this return, and what each one feeds.</p>
        </div>
        {isFirm && <Link to={`/documents?q=${encodeURIComponent(ret.client.name)}`} className="btn sm">Search all documents</Link>}
      </div>
      {body}
    </div>
  )
}
