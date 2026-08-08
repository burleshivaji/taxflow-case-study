export const money = (n, { cents = true } = {}) => {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '—'
  return Number(n).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  })
}

export const pct = (n) => (n === null || n === undefined ? '—' : `${Math.round(n * 100)}%`)

export const shortDate = (iso) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export const dayMonth = (iso) => {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** Human-scale relative time — "3 days ago", not "72 hours ago". */
export const relative = (iso) => {
  if (!iso) return ''
  const then = new Date(iso).getTime()
  const mins = Math.round((Date.now() - then) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.round(hrs / 24)
  if (days < 31) return `${days}d ago`
  const months = Math.round(days / 30)
  if (months < 12) return `${months}mo ago`
  return `${Math.round(months / 12)}y ago`
}

/** Deadline language that says what to do, not just what the date is. */
export const dueLabel = (iso) => {
  if (!iso) return { text: 'No deadline', tone: 'neutral' }
  const days = Math.ceil((new Date(iso).setHours(12, 0, 0, 0) - new Date().setHours(12, 0, 0, 0)) / 86400000)
  if (days < 0) return { text: `${Math.abs(days)}d overdue`, tone: 'critical' }
  if (days === 0) return { text: 'Due today', tone: 'critical' }
  if (days === 1) return { text: 'Due tomorrow', tone: 'warn' }
  if (days <= 7) return { text: `Due in ${days} days`, tone: 'warn' }
  if (days <= 30) return { text: `Due in ${days} days`, tone: 'neutral' }
  return { text: shortDate(iso), tone: 'neutral' }
}

export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()

export const titleCase = (s = '') => s.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export const hueColor = (hue = 210, l = 46) => `hsl(${hue} 58% ${l}%)`
