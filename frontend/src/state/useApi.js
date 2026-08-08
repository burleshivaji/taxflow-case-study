import { useCallback, useEffect, useRef, useState } from 'react'
import { get } from '../api/client'

/**
 * Data fetching with the three states every screen actually needs: loading,
 * error, and a `reload` that doesn't blank the screen (so verifying a field
 * doesn't make the whole review pane flash).
 */
export function useApi(path, { skip = false, deps = [] } = {}) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(!skip)
  const [refreshing, setRefreshing] = useState(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const run = useCallback(
    async (quiet = false) => {
      if (skip || !path) {
        setLoading(false)
        return
      }
      quiet ? setRefreshing(true) : setLoading(true)
      try {
        const res = await get(path)
        if (mounted.current) {
          setData(res)
          setError(null)
        }
      } catch (e) {
        if (mounted.current) setError(e)
      } finally {
        if (mounted.current) {
          setLoading(false)
          setRefreshing(false)
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, skip, ...deps],
  )

  useEffect(() => {
    run(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run])

  return { data, error, loading, refreshing, reload: () => run(true), setData }
}

/** Debounce a fast-changing value (search boxes, filter inputs). */
export function useDebounced(value, ms = 260) {
  const [out, setOut] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setOut(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return out
}
