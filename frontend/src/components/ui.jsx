import { createContext, useCallback, useContext, useEffect, useId, useState } from 'react'
import { hueColor, initials } from '../utils/format'
import { Icon } from './icons'

/* ---------------------------------------------------------------- chips -- */
export function Chip({ tone = 'neutral', children, icon, dot = false, size, ...rest }) {
  return (
    <span className={`chip ${tone}${size === 'lg' ? ' lg' : ''}`} {...rest}>
      {icon && <Icon name={icon} size={12} />}
      {dot && !icon && <i className="dot" />}
      {children}
    </span>
  )
}

export function Avatar({ user, size = '' }) {
  if (!user) {
    return (
      <span className={`avatar ${size}`} style={{ background: 'var(--ink-3)' }}>
        ?
      </span>
    )
  }
  return (
    <span
      className={`avatar ${size}`}
      style={{ background: hueColor(user.hue) }}
      title={`${user.name}${user.title ? ` · ${user.title}` : ''}`}
    >
      {user.initials || initials(user.name)}
    </span>
  )
}

/* --------------------------------------------------------------- layout -- */
export function Card({ children, className = '', ...rest }) {
  return (
    <section className={`card ${className}`} {...rest}>
      {children}
    </section>
  )
}

export function CardHead({ title, sub, action, icon }) {
  return (
    <header className="card-head">
      <div className="row gap-3" style={{ minWidth: 0 }}>
        {icon && <Icon name={icon} size={16} className="muted" />}
        <div style={{ minWidth: 0 }}>
          <h3 className="truncate">{title}</h3>
          {sub && <div className="small muted">{sub}</div>}
        </div>
      </div>
      {action}
    </header>
  )
}

export function Bar({ value, max = 100, tone = '', label }) {
  const w = Math.max(0, Math.min(100, max ? (value / max) * 100 : 0))
  return (
    <div
      className="bar"
      role="progressbar"
      aria-valuenow={Math.round(w)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <span className={tone} style={{ width: `${w}%` }} />
    </div>
  )
}

export function Empty({ icon = 'empty', title, hint, action }) {
  return (
    <div className="empty">
      <Icon name={icon} size={26} className="empty-glyph" strokeWidth={1.4} />
      <div className="strong" style={{ color: 'var(--ink)' }}>{title}</div>
      {hint && (
        <p className="small muted" style={{ marginTop: 6, maxWidth: '46ch', marginInline: 'auto' }}>
          {hint}
        </p>
      )}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  )
}

export function Skeleton({ h = 16, w = '100%', style }) {
  return <div className="skeleton" style={{ height: h, width: w, ...style }} />
}

export function LoadingBlock({ rows = 4 }) {
  return (
    <div className="stack gap-3" style={{ padding: 'var(--s-5)' }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} h={i === 0 ? 22 : 14} w={i === 0 ? '38%' : `${96 - i * 9}%`} />
      ))}
    </div>
  )
}

export function ErrorBlock({ error, onRetry }) {
  return (
    <div className="banner danger" style={{ margin: 'var(--s-4)' }}>
      <Icon name="error" size={16} />
      <div className="grow">
        <div className="strong">Couldn’t load this</div>
        <div className="small">{error?.message || 'Something went wrong.'}</div>
      </div>
      {onRetry && (
        <button className="btn sm" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

/* --------------------------------------------------- progressive disclosure */
export function Disclosure({ label, children, defaultOpen = false, count }) {
  const [open, setOpen] = useState(defaultOpen)
  const id = useId()
  return (
    <div className="disclosure">
      <button
        type="button"
        className="disclosure-toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="chevronRight" size={13} className="caret" />
        {label}
        {count !== undefined && <span className="faint">({count})</span>}
      </button>
      {open && (
        <div className="disclosure-body" id={id}>
          {children}
        </div>
      )}
    </div>
  )
}

/* --------------------------------------------------------------- overlay -- */
export function Modal({ title, sub, children, onClose, footer, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="card-head">
          <div style={{ minWidth: 0 }}>
            <h3>{title}</h3>
            {sub && <div className="small muted">{sub}</div>}
          </div>
          <button className="btn ghost sm icon-only" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </header>
        <div className="card-body">{children}</div>
        {footer && <div className="card-foot row spread gap-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Drawer({ title, sub, children, onClose, footer }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      <div className="scrim" style={{ display: 'block' }} onMouseDown={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header
          className="card-head"
          style={{ position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 2 }}
        >
          <div style={{ minWidth: 0 }}>
            <h3 className="truncate">{title}</h3>
            {sub && <div className="small muted">{sub}</div>}
          </div>
          <button className="btn ghost sm icon-only" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </header>
        <div className="card-body">{children}</div>
        {footer && <div className="card-foot row spread gap-3">{footer}</div>}
      </aside>
    </>
  )
}

/* ---------------------------------------------------------------- toast -- */
const ToastCtx = createContext(null)

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])

  const push = useCallback((message, tone = 'ok') => {
    const id = Math.random().toString(36).slice(2)
    setItems((list) => [...list, { id, message, tone }])
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 4200)
  }, [])

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`}>
            <Icon name={t.tone === 'ok' ? 'success' : t.tone === 'err' ? 'error' : 'info'} size={15} />
            <span className="grow small">{t.message}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export function useToast() {
  return useContext(ToastCtx) || (() => {})
}

/* ------------------------------------------------------------ simulated -- */
/** Marks fabricated data. Kept short — the README carries the detail. */
export function SimNote({ children = 'Sample data' }) {
  return (
    <span className="sim-note tip" data-tip="Sample data generated for this prototype.">
      <Icon name="info" size={12} />
      {children}
    </span>
  )
}
