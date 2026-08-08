/**
 * The application shell.
 *
 * One shell for six roles. Navigation is composed from the active role's
 * capabilities rather than branched per role. The breadcrumb trail and global
 * search live here because orientation has to survive every route change.
 */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../state/AuthContext'
import { get, qs } from '../api/client'
import { useApi, useDebounced } from '../state/useApi'
import { Avatar, Chip } from './ui'
import { Icon } from './icons'
import UploadButton from './UploadButton'

/* ------------------------------------------------------------ crumbs ---- */
const ShellCtx = createContext({ setCrumbs: () => {} })
export const useShell = () => useContext(ShellCtx)

/** Pages declare their own trail, so a deep link opened cold is still oriented. */
export function useCrumbs(crumbs, deps = []) {
  const { setCrumbs } = useShell()
  useEffect(() => {
    setCrumbs(crumbs || [])
    return () => setCrumbs([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

/* -------------------------------------------------------------- theme ---- */
function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('taxflow.theme') || 'system')
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
    localStorage.setItem('taxflow.theme', theme)
  }, [theme])
  return [theme, setTheme]
}

/* ------------------------------------------------------ global search ---- */
function GlobalSearch() {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const debounced = useDebounced(q, 240)
  const [results, setResults] = useState(null)
  const boxRef = useRef(null)
  const inputRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (debounced.trim().length < 2) {
      setResults(null)
      return
    }
    let cancelled = false
    get(`/search${qs({ q: debounced, limit_per_type: 4 })}`)
      .then((r) => !cancelled && setResults(r))
      .catch(() => !cancelled && setResults(null))
    return () => {
      cancelled = true
    }
  }, [debounced])

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
      if (e.key === 'Escape') setOpen(false)
    }
    const onClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onClick)
    }
  }, [])

  const flat = useMemo(
    () => (results?.groups || []).flatMap((g) => g.items.map((i) => ({ ...i, type: g.type }))),
    [results],
  )

  return (
    <div className="search-anchor" ref={boxRef}>
      <Icon name="search" size={15} className="search-glyph" />
      <input
        ref={inputRef}
        className="search-input"
        placeholder="Search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
          setCursor(0)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setCursor((c) => Math.min(c + 1, flat.length - 1))
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            setCursor((c) => Math.max(c - 1, 0))
          }
          if (e.key === 'Enter') {
            if (flat[cursor]) {
              setOpen(false)
              setQ('')
              navigate(flat[cursor].deep_link)
            } else if (q.trim()) {
              setOpen(false)
              navigate(`/search?q=${encodeURIComponent(q)}`)
            }
          }
        }}
        aria-label="Search"
        aria-expanded={open}
      />
      {!q && (
        <span className="search-kbd hide-sm">
          <kbd>⌘K</kbd>
        </span>
      )}

      {open && q.trim().length >= 2 && (
        <div className="search-panel">
          {!results && <div className="small muted" style={{ padding: 'var(--s-4)' }}>Searching…</div>}
          {results?.total === 0 && (
            <div className="small muted" style={{ padding: 'var(--s-4)' }}>
              No matches for “{q}”.
            </div>
          )}
          {results?.groups.map((g) => (
            <div key={g.type}>
              <div className="search-group-label">{g.label}</div>
              {g.items.map((item) => {
                const idx = flat.findIndex((f) => f.type === g.type && f.id === item.id)
                return (
                  <Link
                    key={`${g.type}-${item.id}`}
                    to={item.deep_link}
                    className={`search-hit${idx === cursor ? ' cursor' : ''}`}
                    onClick={() => {
                      setOpen(false)
                      setQ('')
                    }}
                    onMouseEnter={() => setCursor(idx)}
                  >
                    <Icon name={g.type} size={15} className="faint" />
                    <span className="grow" style={{ minWidth: 0 }}>
                      <span className="truncate strong small" style={{ display: 'block' }}>{item.title}</span>
                      <span className="tiny faint truncate" style={{ display: 'block' }}>{item.subtitle}</span>
                    </span>
                  </Link>
                )
              })}
            </div>
          ))}
          {results?.total > 0 && (
            <Link to={`/search?q=${encodeURIComponent(q)}`} className="search-hit" onClick={() => setOpen(false)}>
              <Icon name="next" size={15} className="faint" />
              <span className="small strong">All results for “{q}”</span>
            </Link>
          )}
        </div>
      )}
    </div>
  )
}

/* -------------------------------------------------------- role switcher --- */
function AccountMenu() {
  const { user, switchRole, logout, can } = useAuth()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    window.addEventListener('mousedown', onClick)
    return () => window.removeEventListener('mousedown', onClick)
  }, [])

  if (!user) return null
  const multi = user.roles.length > 1

  return (
    <div style={{ position: 'relative' }} ref={ref}>
      <button className="btn ghost account-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
        <Avatar user={user} size="sm" />
        <span className="hide-sm stack" style={{ alignItems: 'flex-start', lineHeight: 1.2 }}>
          <span className="small strong">{user.name}</span>
          <span className="tiny faint">{user.active_role_label}</span>
        </span>
        <Icon name="chevronDown" size={13} className="faint" />
      </button>

      {open && (
        <div className="menu-pop" role="menu">
          <div className="menu-header">
            <Avatar user={user} size="lg" />
            <div style={{ minWidth: 0 }}>
              <div className="strong truncate">{user.name}</div>
              <div className="tiny faint truncate">{user.email}</div>
            </div>
          </div>

          <div className="menu-section">
            <div className="eyebrow menu-label">{multi ? 'Switch role' : 'Your role'}</div>
            {user.roles.map((r) => (
              <button
                key={r.key}
                className={`persona${r.key === user.active_role ? ' active' : ''}`}
                disabled={busy || r.key === user.active_role}
                onClick={async () => {
                  setBusy(true)
                  try {
                    const u = await switchRole(r.key)
                    setOpen(false)
                    navigate(u.home)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <Icon name={r.side === 'firm' ? 'firm' : 'user'} size={16} className="faint" />
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="small strong" style={{ display: 'block' }}>{r.label}</span>
                  <span className="tiny faint truncate" style={{ display: 'block' }}>{r.scope}</span>
                </span>
                {r.key === user.active_role && <Chip tone="brand">Active</Chip>}
              </button>
            ))}
          </div>

          <div className="menu-section">
            <Link to="/permissions" className="menu-item" onClick={() => setOpen(false)}>
              <Icon name="permissions" size={15} />
              What this role can do
            </Link>
            {can('manage_users') && (
              <Link to="/admin" className="menu-item" onClick={() => setOpen(false)}>
                <Icon name="admin" size={15} />
                Firm settings
              </Link>
            )}
            <Link to="/system" className="menu-item" onClick={() => setOpen(false)}>
              <Icon name="system" size={15} />
              Interaction guide
            </Link>
            <button className="menu-item" onClick={logout}>
              <Icon name="signOut" size={15} />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------ sidebar ---- */
function Sidebar({ open, onClose, counts }) {
  const { user, can } = useAuth()
  const isFirm = user?.side === 'firm'

  // The administrator does no tax work, so the tax doors are not hers. She
  // can't open a document, can't touch a figure, and a Returns list of numbers
  // she may not read is a door onto a locked room. What she does need is to
  // answer "where is my return?" when a client rings — that is the tracker.
  const isAdminOnly = can('manage_users') && !can('edit_working_value')

  // Six items maximum. Reference material lives in the account menu, and the
  // AI queue only appears for people who can act on what's in it.
  const items = isAdminOnly
    ? [
        { to: '/dashboard', icon: 'dashboard', label: 'Dashboard', end: true },
        { to: '/tracker', icon: 'returns', label: 'Client tracker', count: counts.returns },
        // Named for the console, not for one tab inside it — the page opens on
        // client accounts, and calling the door "Firm settings" is a small lie.
        { to: '/admin', icon: 'admin', label: 'Firm admin' },
      ]
    : isFirm
    ? [
        { to: '/dashboard', icon: 'dashboard', label: 'Dashboard', end: true },
        { to: '/returns', icon: 'returns', label: 'Returns', count: counts.returns },
        ...(can('decide_ai_output')
          ? [{ to: '/ai-queue', icon: 'aiQueue', label: 'Review queue', count: counts.ai }]
          : []),
        { to: '/tasks', icon: 'tasks', label: 'Tasks', count: counts.tasks },
        { to: '/messages', icon: 'messages', label: 'Messages', count: counts.messages, alert: counts.messages > 0 },
        { to: '/documents', icon: 'documents', label: 'Documents' },
      ]
    : [
        { to: '/home', icon: 'home', label: 'Home', end: true },
        // Sending a document is an errand, not a destination — it sits in the
        // sidebar so it's reachable from wherever the client happens to be.
        { action: 'upload' },
        { to: '/my-return', icon: 'returns', label: 'My return' },
        { to: '/tasks', icon: 'tasks', label: 'To-do', count: counts.tasks, alert: counts.tasks > 0 },
        { to: '/messages', icon: 'messages', label: 'Messages', count: counts.messages },
      ]

  return (
    <>
      {open && <div className="sidebar-scrim" onClick={onClose} />}
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="sidebar-brand">
          <span className="logo-mark" aria-hidden>TF</span>
          <span className="logo-word">TaxFlow</span>
        </div>

        <nav className="sidebar-scroll">
          <ul>
            {items.map((item) => (
              <li key={item.to || item.action}>
                {item.action === 'upload' ? (
                  <UploadButton onDone={onClose} />
                ) : (
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                    onClick={onClose}
                  >
                    <Icon name={item.icon} size={17} className="nav-icon" />
                    <span className="grow truncate">{item.label}</span>
                    {item.count > 0 && (
                      <span className={`nav-count${item.alert ? ' alert' : ''}`}>{item.count}</span>
                    )}
                  </NavLink>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="sidebar-foot">
          <span className="tiny faint">Prototype · sample data</span>
        </div>
      </aside>
    </>
  )
}

/* -------------------------------------------------------------- shell ---- */
export default function AppShell() {
  const { user } = useAuth()
  const [crumbs, setCrumbs] = useState([])
  const [navOpen, setNavOpen] = useState(false)
  const [theme, setTheme] = useTheme()
  const location = useLocation()
  const isFirm = user?.side === 'firm'

  useEffect(() => setNavOpen(false), [location.pathname])

  const { data: taskData } = useApi(
    `/tasks${qs({
      status: ['open', 'in_progress'],
      mine: isFirm ? true : undefined,
      owner_side: isFirm ? undefined : 'client',
    })}`,
    { deps: [location.pathname, user?.active_role] },
  )
  const { data: threadData } = useApi('/threads?status=awaiting_client&status=awaiting_firm', {
    deps: [location.pathname, user?.active_role],
  })
  const { data: aiData } = useApi('/ai/outputs?status=pending', {
    skip: !isFirm,
    deps: [location.pathname, user?.active_role],
  })
  const { data: retData } = useApi('/returns?page_size=1', {
    deps: [location.pathname, user?.active_role],
  })

  const counts = {
    tasks: taskData?.summary?.open || 0,
    messages: isFirm ? threadData?.summary?.awaiting_firm || 0 : threadData?.summary?.awaiting_client || 0,
    ai: aiData?.summary?.pending || 0,
    returns: retData?.total || 0,
  }

  const ctx = useMemo(() => ({ setCrumbs }), [])
  const themeIcon = theme === 'dark' ? 'themeDark' : theme === 'light' ? 'themeLight' : 'themeSystem'

  return (
    <ShellCtx.Provider value={ctx}>
      <div className="shell">
        <Sidebar open={navOpen} onClose={() => setNavOpen(false)} counts={counts} />

        <div className="main">
          <header className="topbar">
            <button className="btn ghost sm nav-burger" onClick={() => setNavOpen(true)} aria-label="Open navigation">
              <Icon name="menu" size={17} />
            </button>

            <nav className="crumbs grow hide-sm" aria-label="Breadcrumb">
              {crumbs.map((c, i) => (
                <span key={i} className="row gap-1" style={{ minWidth: 0 }}>
                  {i > 0 && <Icon name="chevronRight" size={12} className="sep" />}
                  {c.to && i < crumbs.length - 1 ? (
                    <Link to={c.to} className="truncate">{c.label}</Link>
                  ) : (
                    <span className="current truncate">{c.label}</span>
                  )}
                </span>
              ))}
            </nav>

            <GlobalSearch />

            <button
              className="btn ghost sm icon-only"
              onClick={() => setTheme(theme === 'system' ? 'light' : theme === 'light' ? 'dark' : 'system')}
              aria-label="Change theme"
            >
              <Icon name={themeIcon} size={16} />
            </button>

            <AccountMenu />
          </header>

          <main>
            <Outlet />
          </main>
        </div>
      </div>
    </ShellCtx.Provider>
  )
}
