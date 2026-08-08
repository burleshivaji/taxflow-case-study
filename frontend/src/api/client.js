/**
 * The API client.
 *
 * There is no server. Requests are answered by `./local`, which holds the
 * seeded practice in memory and applies the same scoping, redaction and
 * permission rules the FastAPI backend did.
 *
 * The shape of this module is unchanged on purpose: every page and hook above
 * it still calls `get`/`post`/`patch` and still handles `ApiError`. Swapping
 * the transport shouldn't be visible to the interface, and it isn't.
 */
import { ApiError, handle, resetData, restoreSession } from './local'

export { ApiError, resetData }

const TOKEN_KEY = 'taxflow.token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}
export function setToken(t) {
  if (t) localStorage.setItem(TOKEN_KEY, t)
  else localStorage.removeItem(TOKEN_KEY)
}

let onUnauthorized = () => {}
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn
}

// The session is restored from localStorage before the first request, so a
// refresh keeps you signed in exactly as it did against the server.
restoreSession()

export async function api(path, { method = 'GET', body } = {}) {
  try {
    return await handle(path, { method, body })
  } catch (e) {
    if (e?.status === 401) onUnauthorized()
    throw e
  }
}

export const get = (p, opts) => api(p, opts)
export const post = (p, body) => api(p, { method: 'POST', body })
export const patch = (p, body) => api(p, { method: 'PATCH', body })

/** Build a querystring, dropping empty values and expanding arrays. */
export function qs(params) {
  const sp = new URLSearchParams()
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '' || v === false) return
    if (Array.isArray(v)) v.forEach((item) => sp.append(k, item))
    else sp.append(k, v)
  })
  const s = sp.toString()
  return s ? `?${s}` : ''
}
