/**
 * Tasks (challenges 02 + 04).
 *
 * Every task states who owns it, in words. "Open" tells you nothing about
 * whether you can act; "waiting on the client" does. Selecting a task opens a
 * detail drawer carrying its connected objects, so acting on a request never
 * requires leaving the list to go find the document it's about.
 */
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { patch, qs } from '../api/client'
import { useApi, useDebounced } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { useCrumbs } from '../components/Shell'
import ContextRail from '../components/ContextRail'
import { Avatar, Card, Chip, Drawer, Empty, ErrorBlock, LoadingBlock, useToast } from '../components/ui'
import { DueChip, TaskStatusChip } from '../components/Status'
import { shortDate, titleCase } from '../utils/format'
import { useReturn } from './ReturnLayout'
import { Icon } from '../components/icons'

export default function TasksPage({ global = false }) {
  const scoped = useReturn()
  const ret = global ? null : scoped?.ret
  const { isFirm, can, user } = useAuth()
  // Whether this person does tax work at all — an administrator doesn't, so
  // she can see the queue and reassign, but not tick things off.
  const canWork = can('edit_working_value') || !isFirm
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const q = params.get('q') || ''
  const side = params.get('side') || ''
  const status = params.get('status') || 'open'
  const mine = params.get('mine') === 'true'
  const debouncedQ = useDebounced(q, 260)
  const openTaskId = Number(params.get('task')) || null

  useCrumbs(global ? [{ label: isFirm ? 'Tasks' : 'To-do' }] : [], [global, isFirm])

  const path = useMemo(
    () =>
      `/tasks${qs({
        return_id: ret?.id,
        q: debouncedQ,
        owner_side: side,
        mine: mine || undefined,
        status: status === 'all' ? undefined : status === 'open' ? ['open', 'in_progress', 'blocked'] : [status],
      })}`,
    [ret?.id, debouncedQ, side, status, mine],
  )
  const { data, loading, error, reload } = useApi(path, { deps: [path] })

  const update = (patchObj) => {
    const next = new URLSearchParams(params)
    Object.entries(patchObj).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next, { replace: true })
  }

  const setStatus = async (task, newStatus) => {
    try {
      await patch(`/tasks/${task.id}`, { status: newStatus })
      toast(newStatus === 'done' ? 'Marked complete.' : `Moved to ${titleCase(newStatus)}.`)
      reload()
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  const openTask = data?.items?.find((t) => t.id === openTaskId)
  const s = data?.summary

  const inner = (
    <>
      <Card className="card-pad">
        <div className="row gap-3 wrap">
          <div className="search-anchor" style={{ maxWidth: 280 }}>
            <Icon name="search" size={15} className="search-glyph" />
            <input className="search-input" placeholder="Search tasks…" value={q} onChange={(e) => update({ q: e.target.value })} aria-label="Search tasks" />
          </div>
          <div className="segmented">
            {[['open', 'Open'], ['done', 'Done'], ['all', 'All']].map(([v, l]) => (
              <button key={v} aria-pressed={status === v} onClick={() => update({ status: v })}>{l}</button>
            ))}
          </div>
          {isFirm && (
            <>
              <div className="segmented">
                {[['', 'Anyone'], ['client', 'Client owns'], ['firm', 'Firm owns']].map(([v, l]) => (
                  <button key={v} aria-pressed={side === v} onClick={() => update({ side: v })}>{l}</button>
                ))}
              </div>
              {/* An administrator is never the owner of tax work, so the
                  filter would always come back empty for her. */}
              {canWork && (
                <button className="filter-chip" aria-pressed={mine} onClick={() => update({ mine: mine ? '' : 'true' })}>
                  Assigned to me
                </button>
              )}
            </>
          )}
        </div>

        {s && (
          <div className="row gap-2 wrap" style={{ marginTop: 'var(--s-4)' }}>
            <Chip tone="neutral">{s.open} open</Chip>
            {s.blocking > 0 && <Chip tone="critical">{s.blocking} blocking</Chip>}
            {s.overdue > 0 && <Chip tone="critical">{s.overdue} overdue</Chip>}
            <Chip tone="warn">{s.waiting_on_client} on client</Chip>
            <Chip tone="brand">{s.waiting_on_firm} on firm</Chip>
          </div>
        )}
      </Card>

      {error && <ErrorBlock error={error} onRetry={reload} />}
      {loading && <Card><LoadingBlock rows={6} /></Card>}

      {data && data.items.length === 0 && (
        <Card>
          <Empty icon="verified" title="Nothing here" hint={status === 'open' ? 'No open tasks match these filters.' : 'No tasks match these filters.'} />
        </Card>
      )}

      {data && data.items.length > 0 && (
        <Card>
          {data.items.map((t) => (
            <div key={t.id} className={`list-row${t.id === openTaskId ? ' selected' : ''}`}>
              <button
                className="grow"
                style={{ background: 'none', border: 'none', textAlign: 'left', minWidth: 0, padding: 0 }}
                onClick={() => update({ task: String(t.id) })}
              >
                <div className="row gap-2 wrap">
                  <span className={`strong small${t.status === 'done' ? ' faint' : ''}`} style={{ textDecoration: t.status === 'done' ? 'line-through' : 'none' }}>
                    {t.title}
                  </span>
                  {t.is_blocking && t.status !== 'done' && <Chip tone="critical">Blocking</Chip>}
                </div>
                <div className="row gap-3 wrap tiny faint" style={{ marginTop: 3 }}>
                  {global && t.client_name && <span>{t.client_name}</span>}
                  <span>{titleCase(t.category)}</span>
                  {t.due_date && <span>Due {shortDate(t.due_date)}</span>}
                </div>
              </button>

              <Chip tone={t.owner_side === 'client' ? 'warn' : 'brand'}>
                {t.owner_side === 'client' ? (isFirm ? 'Client' : 'You') : (isFirm ? t.owner?.name?.split(' ')[0] || 'Firm' : 'Your tax team')}
              </Chip>
              {t.status !== 'done' && <DueChip date={t.due_date} />}
              <TaskStatusChip task={t} />

              {t.status !== 'done' && canWork && (isFirm || t.owner_side === 'client') && (
                <button className="btn sm" onClick={() => setStatus(t, 'done')}>Done</button>
              )}
            </div>
          ))}
        </Card>
      )}
    </>
  )

  const wrapper = global ? (
    <div className="page stack gap-4">
      <header className="page-head">
        <div className="page-title-group">
          <h1>{isFirm ? 'Tasks' : 'Your to-do list'}</h1>
          <p className="page-sub">
            {isFirm ? 'Across every return you can see' : 'Everything your tax team needs from you'}
          </p>
        </div>
      </header>
      {inner}
    </div>
  ) : (
    <div className="stack gap-4">
      <div>
        <h2 style={{ fontSize: 'var(--t-lg)' }}>Tasks</h2>
        <p className="small muted">Open items on this return and who owns each one.</p>
      </div>
      {inner}
    </div>
  )

  return (
    <>
      {wrapper}
      {openTask && (
        <Drawer
          title={openTask.title}
          sub={`${titleCase(openTask.category)} · ${openTask.client_name || ''}`}
          onClose={() => update({ task: '' })}
          footer={
            <>
              <TaskStatusChip task={openTask} />
              <div className="row gap-2">
                {openTask.status !== 'done' && (
                  <>
                    {isFirm && openTask.status !== 'blocked' && (
                      <button className="btn sm" onClick={() => setStatus(openTask, 'blocked')}>Mark blocked</button>
                    )}
                    <button className="btn sm primary" onClick={() => setStatus(openTask, 'done')}>Mark done</button>
                  </>
                )}
              </div>
            </>
          }
        >
          <div className="stack gap-4">
            {openTask.description && <p style={{ lineHeight: 1.6 }}>{openTask.description}</p>}

            <div className="grid grid-2 gap-3">
              <Detail label="Owner">
                <span className="row gap-2">
                  {openTask.owner && <Avatar user={openTask.owner} size="sm" />}
                  <span className="small">{openTask.owner?.name || titleCase(openTask.owner_side)}</span>
                </span>
              </Detail>
              <Detail label="Due"><DueChip date={openTask.due_date} /></Detail>
              <Detail label="Priority"><Chip tone={openTask.priority === 'urgent' ? 'critical' : openTask.priority === 'high' ? 'warn' : 'neutral'}>{titleCase(openTask.priority)}</Chip></Detail>
              <Detail label="Blocking"><span className="small">{openTask.is_blocking ? 'Yes — holds up the return' : 'No'}</span></Detail>
            </div>

            <Link to={`/returns/${openTask.return_id}`} className="btn block">Open the return</Link>

            <ContextRail objectType="task" objectId={openTask.id} title="This task connects to" />
          </div>
        </Drawer>
      )}
    </>
  )
}

function Detail({ label, children }) {
  return (
    <div>
      <div className="eyebrow" style={{ marginBottom: 4 }}>{label}</div>
      {children}
    </div>
  )
}
