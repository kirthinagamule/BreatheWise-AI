import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api'

/** Historical PM2.5/PM10 trends for a city (backend caches, so calling from several pages is cheap). */
export function useTrends(city) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const reqId = useRef(0)

  const load = useCallback(async (refresh = false) => {
    if (!city) { setData(null); setError(null); return }
    const id = ++reqId.current
    setLoading(true)
    setError(null)
    try {
      const res = await api.trends(city, refresh)
      if (id === reqId.current) setData(res)
    } catch (err) {
      if (id === reqId.current) { setData(null); setError(err.message) }
    } finally {
      if (id === reqId.current) setLoading(false)
    }
  }, [city])

  useEffect(() => { load(false) }, [load])
  return { data, loading, error, reload: () => load(true) }
}
