import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../services/api'

const AppContext = createContext(null)

function readCity() {
  try { return window.localStorage.getItem('bw_city') || '' } catch { return '' }
}

/** Global state: selected city, saved profile, and the live air-quality snapshot. */
export function AppProvider({ children }) {
  const [city, setCityState] = useState(readCity)
  const [profile, setProfile] = useState(null)
  const [profileLoaded, setProfileLoaded] = useState(false)
  const [air, setAir] = useState(null)
  const [airLoading, setAirLoading] = useState(false)
  const [airError, setAirError] = useState(null)
  const requestId = useRef(0)

  const setCity = useCallback((value) => {
    const next = (value || '').trim()
    setCityState(next)
    try { window.localStorage.setItem('bw_city', next) } catch { /* ignore */ }
  }, [])

  const loadAir = useCallback(async (target, refresh = false) => {
    if (!target) { setAir(null); setAirError(null); return }
    const id = ++requestId.current
    setAirLoading(true)
    setAirError(null)
    try {
      const data = await api.airQuality(target, refresh)
      if (id === requestId.current) setAir(data)
    } catch (err) {
      if (id === requestId.current) { setAir(null); setAirError(err.message) }
    } finally {
      if (id === requestId.current) setAirLoading(false)
    }
  }, [])

  // Load saved profile once. If no city has been chosen yet, adopt the profile's city.
  useEffect(() => {
    let alive = true
    api.getProfile()
      .then((res) => {
        if (!alive) return
        setProfile(res.profile)
        if (res.profile?.city && !readCity()) setCity(res.profile.city)
      })
      .catch(() => {})
      .finally(() => alive && setProfileLoaded(true))
    return () => { alive = false }
  }, [setCity])

  useEffect(() => { loadAir(city) }, [city, loadAir])

  const saveProfile = useCallback(async (data) => {
    const res = await api.saveProfile(data)
    setProfile(res.profile)
    if (res.profile.city) setCity(res.profile.city)
    return res.profile
  }, [setCity])

  const value = useMemo(() => ({
    city, setCity, profile, profileLoaded, saveProfile,
    air, airLoading, airError, refreshAir: () => loadAir(city, true),
  }), [city, setCity, profile, profileLoaded, saveProfile, air, airLoading, airError, loadAir])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
