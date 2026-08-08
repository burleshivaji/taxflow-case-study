import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { get, getToken, post, setToken, setUnauthorizedHandler } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null)
      setUser(null)
    })
    // Skip the round trip when there's no token — otherwise every cold load
    // logs a 401 in the console before the login screen even renders.
    if (!getToken()) {
      setLoading(false)
      return
    }
    get('/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email, password, role) => {
    const res = await post('/auth/login', { email, password, role: role || null })
    setToken(res.access_token)
    setUser(res.user)
    return res.user
  }, [])

  /* Switching role re-mints the JWT. The new token is what scopes every
     subsequent query, so this is a real credential change, not a UI filter. */
  const switchRole = useCallback(async (role) => {
    const res = await post('/auth/switch-role', { role })
    setToken(res.access_token)
    setUser(res.user)
    return res.user
  }, [])

  const logout = useCallback(() => {
    setToken(null)
    setUser(null)
  }, [])

  const refresh = useCallback(async () => {
    const me = await get('/auth/me')
    setUser(me)
    return me
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      switchRole,
      refresh,
      isFirm: user?.side === 'firm',
      can: (capability) => Boolean(user?.capabilities?.includes(capability)),
    }),
    [user, loading, login, logout, switchRole, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
