/**
 * Firm administration.
 *
 * Accounts and people, not tax numbers. Everything on this screen is something
 * an administrator owns outright — contact details, who works on what, who has
 * a login — and nothing on it can change a figure on a return.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { patch, post, qs } from '../api/client'
import { useApi, useDebounced } from '../state/useApi'
import { useAuth } from '../state/AuthContext'
import { useCrumbs } from '../components/Shell'
import {
  Avatar, Card, CardHead, Chip, Empty, ErrorBlock, LoadingBlock, Modal, useToast,
} from '../components/ui'
import { Icon } from '../components/icons'
import { relative, shortDate } from '../utils/format'

const TABS = [
  ['clients', 'Client accounts'],
  ['people', 'People'],
  ['settings', 'Firm settings'],
  ['activity', 'Activity'],
]

export default function AdminPage() {
  const { can } = useAuth()
  const [tab, setTab] = useState('clients')
  useCrumbs([{ label: 'Firm settings' }], [])

  if (!can('manage_users')) {
    return (
      <div className="page">
        <Card>
          <Empty
            icon="locked"
            title="Firm settings are for administrators"
            hint="Switch to your administrator role if you have one."
          />
        </Card>
      </div>
    )
  }

  return (
    <div className="page stack gap-5">
      <header className="page-head">
        <div className="page-title-group">
          <h1>Firm settings</h1>
          <p className="page-sub">Accounts, people and assignments.</p>
        </div>
      </header>

      <div className="tabs">
        {TABS.map(([k, label]) => (
          <button key={k} className={`tab${tab === k ? ' active' : ''}`} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'clients' && <ClientAccounts />}
      {tab === 'people' && <People />}
      {tab === 'settings' && <FirmSettings />}
      {tab === 'activity' && <Activity />}
    </div>
  )
}

/* ---------------------------------------------------------- accounts ---- */
function ClientAccounts() {
  const [q, setQ] = useState('')
  const debounced = useDebounced(q, 250)
  const { data, loading, error, reload } = useApi(`/firm/clients${qs({ q: debounced })}`, {
    deps: [debounced],
  })
  const [editing, setEditing] = useState(null)
  const [assigning, setAssigning] = useState(null)
  const [creating, setCreating] = useState(false)
  const toast = useToast()

  if (error) return <ErrorBlock error={error} onRetry={reload} />

  const remind = async (ret) => {
    try {
      const res = await post(`/firm/returns/${ret.id}/remind`, {})
      toast(`Reminder sent — ${res.items_chased} item${res.items_chased === 1 ? '' : 's'} chased.`)
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  return (
    <>
      <Card>
        <CardHead
          title="Client accounts"
          sub={data ? `${data.total} accounts` : undefined}
          action={
            <div className="row gap-2 wrap">
              <div className="search-anchor" style={{ maxWidth: 220, minWidth: 172 }}>
                <Icon name="search" size={15} className="search-glyph" />
                <input
                  className="search-input"
                  placeholder="Find a client…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Search clients"
                />
              </div>
              <button className="btn primary sm" onClick={() => setCreating(true)}>
                <Icon name="plus" size={14} /> New client
              </button>
            </div>
          }
        />
        {loading && <LoadingBlock rows={6} />}
        {data?.items.length === 0 && <Empty icon="search" title="No accounts match" />}

        {data?.items.slice(0, 30).map((c) => (
          <div key={c.id} className="admin-account">
            <div className="row spread gap-3 wrap">
              <div style={{ minWidth: 0 }}>
                <div className="row gap-2 wrap">
                  <span className="strong">{c.name}</span>
                  {c.entity_type && <Chip tone="neutral">{c.entity_type}</Chip>}
                  {c.segment === 'premium' && <Chip tone="brand">Premium</Chip>}
                  {!c.is_active && <Chip tone="neutral">Inactive</Chip>}
                </div>
                <div className="tiny faint" style={{ marginTop: 4 }}>
                  {[c.email, c.phone, [c.city, c.state].filter(Boolean).join(', ')]
                    .filter(Boolean)
                    .join(' · ') || 'No contact details on file'}
                </div>
                {c.tin_masked && (
                  <div className="tiny faint row gap-1" style={{ marginTop: 2 }}>
                    <Icon name="locked" size={11} />
                    {c.tin_kind} {c.tin_masked}
                  </div>
                )}
              </div>
              <button className="btn sm" onClick={() => setEditing(c)}>
                <Icon name="edit" size={13} /> Edit details
              </button>
            </div>

            <div className="admin-returns">
              {c.returns.map((r) => (
                <div key={r.id} className="row spread gap-3 wrap admin-return-row">
                  <div className="row gap-3 wrap" style={{ minWidth: 0 }}>
                    <Link to={`/returns/${r.id}`} className="small strong">
                      {r.tax_year} {r.form_type}
                    </Link>
                    <Chip tone="neutral">{r.stage.label}</Chip>
                    <span className="tiny faint">
                      {r.preparer ? `Preparer: ${r.preparer.name}` : 'No preparer'}
                      {r.reviewer ? ` · Reviewer: ${r.reviewer.name}` : ''}
                    </span>
                  </div>
                  <div className="row gap-2">
                    <button className="btn sm ghost" onClick={() => remind(r)}>
                      <Icon name="send" size={13} /> Remind
                    </button>
                    <button className="btn sm" onClick={() => setAssigning(r)}>
                      Assign staff
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </Card>

      {editing && (
        <EditClientModal
          client={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
      {assigning && (
        <AssignModal
          ret={assigning}
          onClose={() => setAssigning(null)}
          onSaved={() => {
            setAssigning(null)
            reload()
          }}
        />
      )}
      {creating && (
        <NewClientModal
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false)
            reload()
          }}
        />
      )}
    </>
  )
}

function NewClientModal({ onClose, onSaved }) {
  const [form, setForm] = useState({
    name: '', kind: 'individual', entity_type: 'LLC', contact_name: '',
    email: '', phone: '', city: '', state: '',
  })
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState(null)
  const toast = useToast()
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async () => {
    setBusy(true)
    try {
      const payload = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''))
      if (payload.kind !== 'business') delete payload.entity_type
      const res = await post('/firm/clients', payload)
      setCreated(res)
      toast('Account opened.')
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setBusy(false)
    }
  }

  if (created) {
    return (
      <Modal
        title="Account opened"
        sub={created.client.name}
        onClose={onSaved}
        footer={<button className="btn primary" onClick={onSaved}>Done</button>}
      >
        <div className="stack gap-3">
          <div className="banner ok">
            <Icon name="verified" size={15} />
            <span className="small">
              The client can sign in as <span className="strong">{created.login_email}</span> and will
              land on the welcome checklist.
            </span>
          </div>
          <p className="small muted">
            A {form.kind === 'business' ? 'business' : 'personal'} return has been opened for 2025 at
            the intake stage.
          </p>
          <p className="tiny faint">
            Temporary password <span className="num">{created.temporary_password}</span> — in a real
            deployment this would be an emailed invitation.
          </p>
        </div>
      </Modal>
    )
  }

  return (
    <Modal
      title="Open a new client account"
      onClose={onClose}
      footer={
        <>
          <span className="tiny faint">Creates the account, a login and a 2025 return.</span>
          <div className="row gap-2">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button
              className="btn primary"
              disabled={busy || !form.name || !form.contact_name || !form.email}
              onClick={submit}
            >
              {busy ? 'Creating…' : 'Open account'}
            </button>
          </div>
        </>
      }
    >
      <div className="stack gap-4">
        <div>
          <label className="field-label" htmlFor="nc-kind">Account type</label>
          <select id="nc-kind" className="select" value={form.kind} onChange={set('kind')}>
            <option value="individual">Individual taxpayer</option>
            <option value="business">Business</option>
          </select>
        </div>
        <div className="grid grid-2">
          <div>
            <label className="field-label" htmlFor="nc-name">
              {form.kind === 'business' ? 'Business name' : 'Client name'}
            </label>
            <input id="nc-name" className="input" value={form.name} onChange={set('name')} autoFocus />
          </div>
          {form.kind === 'business' && (
            <div>
              <label className="field-label" htmlFor="nc-entity">Entity type</label>
              <select id="nc-entity" className="select" value={form.entity_type} onChange={set('entity_type')}>
                {['LLC', 'S-Corp', 'Partnership', 'C-Corp', 'Sole proprietorship'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="grid grid-2">
          <div>
            <label className="field-label" htmlFor="nc-contact">Main contact</label>
            <input id="nc-contact" className="input" value={form.contact_name} onChange={set('contact_name')} />
          </div>
          <div>
            <label className="field-label" htmlFor="nc-email">Email</label>
            <input id="nc-email" className="input" type="email" value={form.email} onChange={set('email')} />
          </div>
        </div>
        <div className="grid grid-3">
          <div>
            <label className="field-label" htmlFor="nc-phone">Phone</label>
            <input id="nc-phone" className="input" value={form.phone} onChange={set('phone')} />
          </div>
          <div>
            <label className="field-label" htmlFor="nc-city">City</label>
            <input id="nc-city" className="input" value={form.city} onChange={set('city')} />
          </div>
          <div>
            <label className="field-label" htmlFor="nc-state">State</label>
            <input id="nc-state" className="input" maxLength={2} value={form.state} onChange={set('state')} />
          </div>
        </div>
      </div>
    </Modal>
  )
}

/* --------------------------------------------------- firm settings ---- */
function FirmSettings() {
  const { data, loading, error, reload } = useApi('/firm/settings')
  const { data: staff } = useApi('/admin/users')
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  if (error) return <ErrorBlock error={error} onRetry={reload} />
  if (loading || !data) return <Card><LoadingBlock rows={5} /></Card>

  const save = async (payload) => {
    setBusy(true)
    try {
      await patch('/firm/settings', payload)
      toast('Settings updated.')
      reload()
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setBusy(false)
    }
  }

  const reviewers = (staff || []).filter(
    (u) => u.is_active && u.roles.some((r) => r.key === 'reviewer'),
  )

  return (
    <Card>
      <CardHead title="Firm settings" sub="Applies across every return" />
      <div className="card-body stack gap-5" style={{ maxWidth: 560 }}>
        <div>
          <label className="field-label" htmlFor="fs-name">Firm name</label>
          <input
            id="fs-name"
            className="input"
            defaultValue={data.firm_name}
            onBlur={(e) => e.target.value !== data.firm_name && save({ firm_name: e.target.value })}
          />
        </div>

        <div>
          <label className="field-label" htmlFor="fs-reviewer">Default reviewer on new returns</label>
          <select
            id="fs-reviewer"
            className="select"
            value={data.default_reviewer_id || ''}
            disabled={busy}
            onChange={(e) => save({ default_reviewer_id: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">None</option>
            {reviewers.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
          <p className="tiny faint" style={{ marginTop: 6 }}>
            Only people holding the reviewer role can be chosen.
          </p>
        </div>

        <div>
          <label className="field-label" htmlFor="fs-lead">Chase clients this many days before a deadline</label>
          <input
            id="fs-lead"
            className="input num"
            type="number"
            min={1}
            max={60}
            defaultValue={data.reminder_lead_days}
            onBlur={(e) =>
              Number(e.target.value) !== data.reminder_lead_days &&
              save({ reminder_lead_days: Number(e.target.value) })
            }
          />
        </div>

        <label className="row gap-3" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={data.require_reviewer_signoff}
            disabled={busy}
            onChange={(e) => save({ require_reviewer_signoff: e.target.checked })}
          />
          <span>
            <span className="small strong" style={{ display: 'block' }}>
              Require a reviewer to sign off before filing
            </span>
            <span className="tiny faint">
              Turning this off would let a preparer file their own work. Leave it on.
            </span>
          </span>
        </label>
      </div>
      <div className="card-foot tiny faint">
        Changes are recorded in the activity log against your name.
      </div>
    </Card>
  )
}

function EditClientModal({ client, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: client.name || '',
    entity_type: client.entity_type || '',
    email: client.email || '',
    phone: client.phone || '',
    address_line: client.address_line || '',
    city: client.city || '',
    state: client.state || '',
    postal_code: client.postal_code || '',
  })
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const save = async () => {
    setBusy(true)
    try {
      const payload = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''))
      await patch(`/firm/clients/${client.id}`, payload)
      toast('Account updated. The change is in the activity log.')
      onSaved()
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Edit account details"
      sub={client.name}
      onClose={onClose}
      footer={
        <>
          <span className="tiny faint">Recorded against your name.</span>
          <div className="row gap-2">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={busy} onClick={save}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </>
      }
    >
      <div className="stack gap-4">
        <div className="banner">
          <Icon name="info" size={15} />
          <span className="small">
            Contact and business details only. Nothing here affects a figure on the return.
          </span>
        </div>

        <div>
          <label className="field-label" htmlFor="ac-name">Account name</label>
          <input id="ac-name" className="input" value={form.name} onChange={set('name')} />
        </div>
        {client.kind === 'business' && (
          <div>
            <label className="field-label" htmlFor="ac-entity">Entity type</label>
            <select id="ac-entity" className="select" value={form.entity_type} onChange={set('entity_type')}>
              {['LLC', 'S-Corp', 'Partnership', 'C-Corp', 'Sole proprietorship'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        )}
        <div className="grid grid-2">
          <div>
            <label className="field-label" htmlFor="ac-email">Email</label>
            <input id="ac-email" className="input" type="email" value={form.email} onChange={set('email')} />
          </div>
          <div>
            <label className="field-label" htmlFor="ac-phone">Phone</label>
            <input id="ac-phone" className="input" value={form.phone} onChange={set('phone')} />
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="ac-addr">Mailing address</label>
          <input id="ac-addr" className="input" value={form.address_line} onChange={set('address_line')} />
        </div>
        <div className="grid grid-3">
          <div>
            <label className="field-label" htmlFor="ac-city">City</label>
            <input id="ac-city" className="input" value={form.city} onChange={set('city')} />
          </div>
          <div>
            <label className="field-label" htmlFor="ac-state">State</label>
            <input id="ac-state" className="input" maxLength={2} value={form.state} onChange={set('state')} />
          </div>
          <div>
            <label className="field-label" htmlFor="ac-zip">ZIP</label>
            <input id="ac-zip" className="input" value={form.postal_code} onChange={set('postal_code')} />
          </div>
        </div>

        {client.tin_masked && (
          <div className="banner warn">
            <Icon name="locked" size={15} />
            <div className="small">
              <span className="strong">{client.tin_kind} {client.tin_masked}</span> — identifiers
              can’t be changed here. They need verified documentation.
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}

function AssignModal({ ret, onClose, onSaved }) {
  const { data: staff } = useApi('/admin/users')
  const [prep, setPrep] = useState(ret.preparer?.id || '')
  const [rev, setRev] = useState(ret.reviewer?.id || '')
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const withRole = (key) =>
    (staff || []).filter((u) => u.is_active && u.roles.some((r) => r.key === key))

  const preparers = [...withRole('preparer'), ...withRole('seasonal')]
  const reviewers = withRole('reviewer')

  const save = async () => {
    setBusy(true)
    try {
      await post(`/firm/returns/${ret.id}/assign`, {
        preparer_id: prep ? Number(prep) : null,
        reviewer_id: rev ? Number(rev) : null,
      })
      toast('Assignment updated.')
      onSaved()
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Assign staff"
      sub={`${ret.tax_year} ${ret.form_type}`}
      onClose={onClose}
      footer={
        <>
          <span className="tiny faint">Both people are notified in the return’s history.</span>
          <div className="row gap-2">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button className="btn primary" disabled={busy} onClick={save}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </>
      }
    >
      <div className="stack gap-4">
        <div>
          <label className="field-label" htmlFor="as-prep">Preparer</label>
          <select id="as-prep" className="select" value={prep} onChange={(e) => setPrep(e.target.value)}>
            <option value="">Unassigned</option>
            {preparers.map((u) => (
              <option key={u.id} value={u.id}>{u.name} — {u.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="as-rev">Reviewer</label>
          <select id="as-rev" className="select" value={rev} onChange={(e) => setRev(e.target.value)}>
            <option value="">Unassigned</option>
            {reviewers.map((u) => (
              <option key={u.id} value={u.id}>{u.name} — {u.title}</option>
            ))}
          </select>
          <p className="tiny faint" style={{ marginTop: 6 }}>
            Only a reviewer can sign a return off, so leaving this empty blocks filing.
          </p>
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------ people ---- */
function People() {
  const { data, loading, error, reload } = useApi('/admin/users')
  const [inviting, setInviting] = useState(false)
  const [side, setSide] = useState('firm')
  const toast = useToast()

  if (error) return <ErrorBlock error={error} onRetry={reload} />

  const FIRM_ROLES = ['preparer', 'reviewer', 'admin', 'seasonal']
  const isFirmPerson = (u) => u.roles.some((r) => FIRM_ROLES.includes(r.key))
  const shown = (data || []).filter(
    (u) => side === 'all' || (side === 'firm' ? isFirmPerson(u) : !isFirmPerson(u)),
  )

  const toggle = async (u) => {
    try {
      await patch(`/firm/users/${u.id}`, { is_active: !u.is_active })
      toast(u.is_active ? `${u.name} deactivated.` : `${u.name} reactivated.`)
      reload()
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  const resetAccess = async (u) => {
    try {
      const res = await post(`/firm/users/${u.id}/reset-access`, {})
      toast(res.message)
    } catch (e) {
      toast(e.message, 'err')
    }
  }

  return (
    <Card>
      <CardHead
        title="People"
        sub={data ? `${shown.length} of ${data.length} accounts` : undefined}
        action={
          <div className="row gap-2 wrap">
            <div className="segmented">
              {[['firm', 'Firm staff'], ['clients', 'Client contacts'], ['all', 'All']].map(
                ([k, label]) => (
                  <button key={k} aria-pressed={side === k} onClick={() => setSide(k)}>
                    {label}
                  </button>
                ),
              )}
            </div>
            <button className="btn primary sm" onClick={() => setInviting(true)}>
              <Icon name="plus" size={14} /> Invite someone
            </button>
          </div>
        }
      />
      {inviting && (
        <InviteModal
          onClose={() => setInviting(false)}
          onSaved={() => {
            setInviting(false)
            reload()
          }}
        />
      )}
      {loading && <LoadingBlock rows={6} />}
      {data && (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Name</th>
                <th className="hide-sm">Roles</th>
                <th className="hide-sm">Last signed in</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.id}>
                  <td>
                    <span className="row gap-2">
                      <Avatar user={u} size="sm" />
                      <span style={{ minWidth: 0 }}>
                        <span className="small strong truncate" style={{ display: 'block' }}>{u.name}</span>
                        <span className="tiny faint">{u.title}</span>
                      </span>
                    </span>
                  </td>
                  <td className="hide-sm">
                    <div className="row gap-1 wrap">
                      {u.roles.map((r) => (
                        <Chip key={r.key} tone="neutral">{r.label}</Chip>
                      ))}
                    </div>
                  </td>
                  <td className="hide-sm tiny faint">
                    {u.last_login_at ? relative(u.last_login_at) : 'Never'}
                  </td>
                  <td>
                    {u.is_active ? (
                      <Chip tone="ok">Active</Chip>
                    ) : (
                      <Chip tone="neutral">Deactivated</Chip>
                    )}
                  </td>
                  <td className="right">
                    <div className="row gap-2" style={{ justifyContent: 'flex-end' }}>
                      {u.is_active && (
                        <button className="btn sm ghost" onClick={() => resetAccess(u)}>
                          Reset access
                        </button>
                      )}
                      <button className="btn sm" onClick={() => toggle(u)}>
                        {u.is_active ? 'Deactivate' : 'Reactivate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="card-foot tiny faint">
        Accounts are deactivated, never deleted — their name is attached to decisions in the
        activity log.
      </div>
    </Card>
  )
}

function InviteModal({ onClose, onSaved }) {
  const [form, setForm] = useState({ full_name: '', email: '', title: '', role: 'preparer' })
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async () => {
    setBusy(true)
    try {
      await post('/firm/users', {
        full_name: form.full_name,
        email: form.email,
        title: form.title || null,
        roles: [form.role],
      })
      toast(`${form.full_name} invited.`)
      onSaved()
    } catch (e) {
      toast(e.message, 'err')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Invite someone to the firm"
      onClose={onClose}
      footer={
        <>
          <span className="tiny faint">They’ll be able to sign in straight away.</span>
          <div className="row gap-2">
            <button className="btn" onClick={onClose}>Cancel</button>
            <button
              className="btn primary"
              disabled={busy || !form.full_name || !form.email}
              onClick={submit}
            >
              {busy ? 'Inviting…' : 'Send invitation'}
            </button>
          </div>
        </>
      }
    >
      <div className="stack gap-4">
        <div className="grid grid-2">
          <div>
            <label className="field-label" htmlFor="iv-name">Full name</label>
            <input id="iv-name" className="input" value={form.full_name} onChange={set('full_name')} autoFocus />
          </div>
          <div>
            <label className="field-label" htmlFor="iv-email">Work email</label>
            <input id="iv-email" className="input" type="email" value={form.email} onChange={set('email')} />
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="iv-title">Job title</label>
          <input id="iv-title" className="input" value={form.title} onChange={set('title')} />
        </div>
        <div>
          <label className="field-label" htmlFor="iv-role">Role</label>
          <select id="iv-role" className="select" value={form.role} onChange={set('role')}>
            <option value="preparer">Tax preparer</option>
            <option value="reviewer">Reviewer</option>
            <option value="seasonal">Seasonal staff</option>
            <option value="admin">Firm administrator</option>
          </select>
          <p className="tiny faint" style={{ marginTop: 6 }}>
            You can add a second role later — that’s how someone becomes both an administrator and
            a reviewer.
          </p>
        </div>
      </div>
    </Modal>
  )
}

/* ---------------------------------------------------------- activity ---- */
function Activity() {
  const { data, loading, error, reload } = useApi('/admin/audit?limit=80')
  if (error) return <ErrorBlock error={error} onRetry={reload} />

  return (
    <Card>
      <CardHead title="Activity" sub="Every decision and account change, newest first" />
      {loading && <LoadingBlock rows={8} />}
      {data?.length === 0 && <Empty icon="task" title="Nothing recorded yet" />}
      {data?.length > 0 && (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Action</th>
                <th className="hide-sm">Change</th>
                <th>Who</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {data.map((a) => (
                <tr key={a.id}>
                  <td>
                    <div className="small strong">{a.action.replace(/[._]/g, ' ')}</div>
                    <div className="tiny faint">{a.object_type} #{a.object_id}</div>
                  </td>
                  <td className="hide-sm small">
                    {a.before && (
                      <span className="num" style={{ textDecoration: 'line-through', opacity: 0.55 }}>
                        {a.before}
                      </span>
                    )}
                    {a.before && a.after && ' → '}
                    {a.after && <span className="num">{a.after}</span>}
                    {a.note && <div className="tiny faint">{a.note}</div>}
                  </td>
                  <td className="small">
                    {a.actor?.name || '—'}
                    <div className="tiny faint">{a.actor_role}</div>
                  </td>
                  <td className="tiny faint nowrap">{shortDate(a.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
