/**
 * Collaboration layer (challenge 02).
 *
 * Four decisions keep this from becoming another inbox:
 *  1. Every thread is anchored to something — a document, a return line, or the
 *     return itself. There is no way to start a conversation about nothing.
 *  2. Internal notes and client messages live in the same thread but are
 *     visually and server-side distinct. A preparer never has to remember which
 *     window they're typing in; the composer itself changes colour.
 *  3. "Who owns the next action" is a field, set explicitly when you reply —
 *     not inferred from who spoke last, which is where shared inboxes lose
 *     track of requests.
 *  4. Outstanding requests are tasks, not messages, so they can be counted and
 *     chased. The thread is the discussion; the task is the obligation.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { patch, post, qs } from '../api/client'
import { useApi, useDebounced } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { useCrumbs } from '../components/Shell'
import ContextRail from '../components/ContextRail'
import { Avatar, Card, CardHead, Chip, Empty, ErrorBlock, LoadingBlock, useToast } from '../components/ui'
import { ThreadStatusChip } from '../components/Status'
import { relative } from '../utils/format'
import { useReturn } from './ReturnLayout'
import { Icon } from '../components/icons'

export default function MessagesPage({ global = false }) {
  const scoped = useReturn()
  const ret = global ? null : scoped?.ret
  const { isFirm, can, user } = useAuth()
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const q = params.get('q') || ''
  const filter = params.get('filter') || 'open'
  const debouncedQ = useDebounced(q, 260)
  const activeId = Number(params.get('thread')) || null

  useCrumbs(global ? [{ label: 'Messages' }] : [], [global])

  const listPath = useMemo(
    () =>
      `/threads${qs({
        return_id: ret?.id,
        q: debouncedQ,
        status: filter === 'resolved' ? ['resolved'] : filter === 'all' ? undefined : ['awaiting_client', 'awaiting_firm'],
        awaiting: filter === 'mine' ? (isFirm ? 'firm' : 'client') : undefined,
        visibility: filter === 'internal' ? 'internal' : undefined,
      })}`,
    [ret?.id, debouncedQ, filter, isFirm],
  )
  const { data: list, loading, error, reload } = useApi(listPath, { deps: [listPath] })

  // Land on something rather than an empty pane.
  useEffect(() => {
    if (!list?.items?.length || activeId) return
    const next = new URLSearchParams(params)
    next.set('thread', String(list.items[0].id))
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list])

  const select = (id) => {
    const next = new URLSearchParams(params)
    next.set('thread', String(id))
    setParams(next, { replace: true })
  }

  const filters = isFirm
    ? [['open', 'Open'], ['mine', 'Awaiting the firm'], ['internal', 'Internal only'], ['resolved', 'Resolved'], ['all', 'All']]
    // For a client, everything shared about the return lives in one place —
    // the conversation and the paperwork are the same exchange, so documents
    // sit alongside the filters rather than on a screen of their own.
    : [['open', 'Open'], ['mine', 'Waiting on you'], ['resolved', 'Resolved'], ['all', 'All'], ['documents', 'Documents']]

  const showingDocuments = !isFirm && filter === 'documents'

  const inner = (
    <div className="split">
      {/* --- thread list ------------------------------------------------- */}
      <Card style={{ alignSelf: 'start' }}>
        <div className="card-body" style={{ paddingBottom: 'var(--s-3)' }}>
          <div className="search-anchor" style={{ maxWidth: '100%' }}>
            <Icon name="search" size={15} className="search-glyph" />
            <input
              className="search-input"
              placeholder="Search conversations…"
              value={q}
              onChange={(e) => {
                const next = new URLSearchParams(params)
                e.target.value ? next.set('q', e.target.value) : next.delete('q')
                setParams(next, { replace: true })
              }}
              aria-label="Search conversations"
            />
          </div>
          <div className="row gap-2 wrap" style={{ marginTop: 'var(--s-3)' }}>
            {filters.map(([v, l]) => (
              <button
                key={v}
                className="filter-chip"
                aria-pressed={filter === v}
                onClick={() => {
                  const next = new URLSearchParams(params)
                  next.set('filter', v)
                  next.delete('thread')
                  setParams(next, { replace: true })
                }}
              >
                {l}
              </button>
            ))}
          </div>
          {/* Conversation counts mean nothing in the documents view. */}
          {list?.summary && !showingDocuments && (
            <div className="row gap-2 wrap" style={{ marginTop: 'var(--s-3)' }}>
              <Chip tone="warn">{list.summary.awaiting_client} on client</Chip>
              <Chip tone="brand">{list.summary.awaiting_firm} on firm</Chip>
              {isFirm && list.summary.internal > 0 && <Chip tone="neutral">{list.summary.internal} internal</Chip>}
            </div>
          )}
        </div>

        {showingDocuments ? (
          <ClientDocuments returnId={ret?.id} />
        ) : (
          <>
        {loading && <LoadingBlock rows={5} />}
        {error && <ErrorBlock error={error} onRetry={reload} />}
        {list && list.items.length === 0 && (
          <Empty icon="thread" title="No conversations" hint="Nothing matches these filters." />
        )}

        {list?.items.map((t) => (
          <button
            key={t.id}
            className={`list-row clickable${t.id === activeId ? ' selected' : ''}`}
            style={{ width: '100%', textAlign: 'left', border: 'none', background: t.id === activeId ? undefined : 'transparent' }}
            onClick={() => select(t.id)}
          >
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="row gap-2 wrap">
                <span className="small strong truncate">{t.subject}</span>
                {t.visibility === 'internal' && <Chip tone="warn">Internal</Chip>}
              </span>
              <span className="tiny faint truncate" style={{ display: 'block', marginTop: 2 }}>
                {t.last_message_preview}
              </span>
              <span className="row gap-2 wrap" style={{ marginTop: 6 }}>
                <ThreadStatusChip thread={t} />
                {t.internal_note_count > 0 && (
                  <span className="tiny faint">{t.internal_note_count} internal note{t.internal_note_count === 1 ? '' : 's'}</span>
                )}
              </span>
            </span>
            <span className="tiny faint nowrap">{relative(t.last_message_at)}</span>
          </button>
        ))}
          </>
        )}
      </Card>

      {/* --- thread detail ------------------------------------------------ */}
      <div className="stack gap-4">
        {showingDocuments ? (
          <Card>
            <Empty
              icon="document"
              title="Everything you've sent us"
              hint="Use “Send a document” in the sidebar to add another. We'll read it and come back to you here if anything's unclear."
            />
          </Card>
        ) : activeId ? (
          <ThreadDetail threadId={activeId} onChanged={reload} isFirm={isFirm} can={can} toast={toast} me={user} />
        ) : (
          <Card><Empty icon="back" title="Pick a conversation" hint="Threads are attached to a document or a return line, so you always know what they're about." /></Card>
        )}
      </div>
    </div>
  )

  if (global) {
    return (
      <div className="page wide stack gap-4">
        <header className="page-head">
          <div className="page-title-group">
            <h1>Messages</h1>
            <p className="page-sub">
              {isFirm
                ? 'Every conversation across your returns, with internal notes kept separate'
                : 'Everything your tax team has asked or told you'}
            </p>
          </div>
          {isFirm && <NewThreadButton onCreated={reload} />}
        </header>
        {inner}
      </div>
    )
  }

  return (
    <div className="stack gap-4">
      <div className="row spread gap-3 wrap">
        <div>
          <h2 style={{ fontSize: 'var(--t-lg)' }}>Messages</h2>
          <p className="small muted">Conversations attached to this return, its documents and its lines.</p>
        </div>
        <NewThreadButton returnId={ret.id} onCreated={reload} />
      </div>
      {inner}
    </div>
  )
}

/* ------------------------------------------------------------------------ */
function ThreadDetail({ threadId, onChanged, isFirm, can, toast, me }) {
  const { data, loading, error, reload } = useApi(`/threads/${threadId}`, { deps: [threadId] })
  // Default to whichever kind of message this person is allowed to write —
  // otherwise seasonal staff type a reply and hit a refusal on send.
  const internalOnly = isFirm && !can('message_client')
  const [body, setBody] = useState('')
  const [internal, setInternal] = useState(internalOnly)
  const [handOff, setHandOff] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setBody('')
    setInternal(internalOnly)
    setHandOff('')
  }, [threadId, internalOnly])

  if (loading) return <Card><LoadingBlock rows={6} /></Card>
  if (error) return <ErrorBlock error={error} onRetry={reload} />
  if (!data) return null

  const send = async () => {
    if (!body.trim()) return
    setBusy(true)
    try {
      await post(`/threads/${data.id}/messages`, {
        body,
        visibility: internal ? 'internal' : 'shared',
        hand_off_to_side: handOff || null,
      })
      setBody('')
      setHandOff('')
      toast(internal ? 'Internal note added — the client cannot see it.' : 'Message sent.')
      reload()
      onChanged?.()
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setBusy(false)
    }
  }

  const resolve = async () => {
    await patch(`/threads/${data.id}`, { status: data.status === 'resolved' ? 'awaiting_firm' : 'resolved' })
    toast(data.status === 'resolved' ? 'Reopened.' : 'Marked resolved.')
    reload()
    onChanged?.()
  }

  const canWriteShared = !isFirm || can('message_client')
  const canWriteInternal = isFirm && can('write_internal_notes')

  return (
    <>
      <Card>
        <div className="card-head">
          <div style={{ minWidth: 0 }}>
            <div className="row gap-2 wrap">
              <h3 className="truncate">{data.subject}</h3>
              {data.visibility === 'internal' && <Chip tone="warn">Internal thread</Chip>}
            </div>
            <div className="small muted" style={{ marginTop: 2 }}>
              {data.message_count} message{data.message_count === 1 ? '' : 's'} · started {relative(data.created_at)}
            </div>
          </div>
          <div className="row gap-2">
            <ThreadStatusChip thread={data} />
            {isFirm && (
              <button className="btn sm" onClick={resolve}>
                {data.status === 'resolved' ? 'Reopen' : 'Resolve'}
              </button>
            )}
          </div>
        </div>

        {/* Ownership, stated rather than implied. */}
        {data.status !== 'resolved' && (
          <div className="card-body tight">
            <div className={`owner-banner ${data.next_action_side}`}>
              <Icon name={data.next_action_side === 'client' ? 'user' : 'firm'} size={15} />
              <div className="grow small">
                <span className="strong">
                  {data.next_action_side === 'client'
                    ? isFirm ? 'Waiting on the client' : 'Waiting on you'
                    : isFirm ? 'Waiting on the firm' : 'Waiting on your tax team'}
                </span>
                {data.next_action_user && <span> · {data.next_action_user.name}</span>}
              </div>
            </div>
          </div>
        )}

        <div className="card-body">
          {data.messages.map((m) => (
            <article key={m.id} className={`msg${m.visibility === 'internal' ? ' internal' : ''}`}>
              <Avatar user={m.author} />
              <div className="grow" style={{ minWidth: 0 }}>
                <div className="row gap-2 wrap">
                  <span className="small strong">{m.author?.name}</span>
                  {m.author?.title && <span className="tiny faint">{m.author.title}</span>}
                  {m.visibility === 'internal' && <Chip tone="warn">Internal — not visible to the client</Chip>}
                  <span className="grow" />
                  <span className="tiny faint nowrap">{relative(m.created_at)}</span>
                </div>
                <div className="msg-body small">{m.body}</div>
              </div>
            </article>
          ))}
        </div>

        {/* --- composer --------------------------------------------------- */}
        {(canWriteShared || canWriteInternal) && (
          <div className="card-body" style={{ borderTop: '1px solid var(--border)' }}>
            <div className={`composer${internal ? ' internal' : ''}`}>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={internal ? 'Internal note — the client will never see this…' : 'Write a reply…'}
                aria-label="Message body"
              />
              <div className="composer-bar">
                <div className="row gap-3 wrap">
                  {/* Only offer the choice to people who have one. A greyed-out
                      "To the client" for someone who can never use it is a
                      worse answer than not raising the question. */}
                  {isFirm && canWriteShared && canWriteInternal && (
                    <div className="segmented">
                      <button aria-pressed={!internal} onClick={() => setInternal(false)}>
                        To the client
                      </button>
                      <button className="warn" aria-pressed={internal} onClick={() => setInternal(true)}>
                        Internal note
                      </button>
                    </div>
                  )}
                  {isFirm && !canWriteShared && canWriteInternal && (
                    <Chip tone="warn" icon="locked">Internal note</Chip>
                  )}
                  {!internal && (
                    <select className="select" style={{ width: 190, height: 30 }} value={handOff} onChange={(e) => setHandOff(e.target.value)}>
                      <option value="">Hand off automatically</option>
                      <option value="client">Next action: client</option>
                      <option value="firm">Next action: firm</option>
                    </select>
                  )}
                </div>
                <button className="btn sm primary" onClick={send} disabled={busy || !body.trim()}>
                  {busy ? 'Sending…' : internal ? 'Add note' : 'Send'}
                </button>
              </div>
            </div>
            {isFirm && !canWriteShared && (
              <p className="tiny faint" style={{ marginTop: 6 }}>
                Anything you write here stays inside the firm. Your preparer contacts the client.
              </p>
            )}
          </div>
        )}
      </Card>

      <ContextRail objectType="thread" objectId={data.id} title="This conversation is about" />
    </>
  )
}

/* ------------------------------------------------------------------------ */
function NewThreadButton({ returnId, onCreated }) {
  const { can } = useAuth()
  const [open, setOpen] = useState(false)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [visibility, setVisibility] = useState(can('message_client') ? 'shared' : 'internal')
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  if (!returnId) return null

  const create = async () => {
    setBusy(true)
    try {
      await post('/threads', {
        return_id: returnId,
        subject,
        body,
        visibility,
        topic: 'general',
        next_action_side: visibility === 'internal' ? 'firm' : 'client',
      })
      toast('Conversation started.')
      setOpen(false)
      setSubject('')
      setBody('')
      onCreated?.()
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="btn primary sm" onClick={() => setOpen(true)}>New conversation</button>
      {open && (
        <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="New conversation">
            <div className="card-head">
              <h3>New conversation</h3>
              <button className="btn ghost sm" onClick={() => setOpen(false)} aria-label="Close">
                <Icon name="close" size={15} />
              </button>
            </div>
            <div className="card-body stack gap-4">
              <div>
                <label className="field-label" htmlFor="nt-subject">Subject</label>
                <input id="nt-subject" className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Missing 1099-INT" autoFocus />
              </div>
              <div>
                <label className="field-label" htmlFor="nt-body">Message</label>
                <textarea id="nt-body" className="textarea" value={body} onChange={(e) => setBody(e.target.value)} />
              </div>
              <div>
                <span className="field-label">Visibility</span>
                {can('message_client') ? (
                  <div className="segmented">
                    <button aria-pressed={visibility === 'shared'} onClick={() => setVisibility('shared')}>
                      Visible to the client
                    </button>
                    <button className="warn" aria-pressed={visibility === 'internal'} onClick={() => setVisibility('internal')}>
                      Internal only
                    </button>
                  </div>
                ) : (
                  <Chip tone="warn" icon="locked">Internal only</Chip>
                )}
                <p className="tiny faint" style={{ marginTop: 6 }}>
                  {visibility === 'internal'
                    ? 'Firm staff only. The thread will not appear in the client’s view at all.'
                    : 'The client will see this thread and be notified.'}
                </p>
              </div>
            </div>
            <div className="card-foot row spread gap-3">
              <span className="tiny faint">Threads are attached to this return.</span>
              <div className="row gap-2">
                <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
                <button className="btn primary" disabled={busy || subject.length < 3 || !body.trim()} onClick={create}>
                  {busy ? 'Creating…' : 'Start conversation'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/* ------------------------------------------------- the client's documents ---
 * Everything the client has sent, shown in their language.
 *
 * The firm's list carries processing states — "needs checking", "hard to read",
 * "firm scan". Those describe the firm's job queue, and to a client they read
 * as something they got wrong. So this shows two states only: we're reading it,
 * or we've got it. The rest stays on the firm's side of the wall.
 * --------------------------------------------------------------------------- */
function ClientDocuments({ returnId }) {
  const { data, loading, error, reload } = useApi(
    `/documents${qs({ return_id: returnId, page_size: 100 })}`,
    { deps: [returnId] },
  )

  // A document sent while this list is already on screen doesn't change the
  // route, so nothing would refetch on its own.
  useEffect(() => {
    const onChanged = () => reload()
    window.addEventListener('taxflow:documents-changed', onChanged)
    return () => window.removeEventListener('taxflow:documents-changed', onChanged)
  }, [reload])

  if (loading) return <LoadingBlock rows={5} />
  if (error) return <ErrorBlock error={error} onRetry={reload} />
  if (!data?.items.length) {
    return (
      <Empty
        icon="document"
        title="Nothing sent yet"
        hint="Use “Send a document” in the sidebar to send us your first one."
      />
    )
  }

  return (
    <>
      {data.items.map((d) => {
        const beingRead = d.status === 'reading'
        return (
          <Link key={d.id} to={d.deep_link} className="list-row clickable">
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="small strong truncate" style={{ display: 'block' }}>{d.name}</span>
              <span className="tiny faint">
                {d.doc_type} · {d.page_count} page{d.page_count === 1 ? '' : 's'}
              </span>
            </span>
            <Chip tone={beingRead ? 'neutral' : 'ok'}>
              {beingRead ? 'We’re reading it' : 'We’ve got it'}
            </Chip>
            <span className="tiny faint nowrap">{relative(d.uploaded_at)}</span>
          </Link>
        )
      })}
    </>
  )
}
