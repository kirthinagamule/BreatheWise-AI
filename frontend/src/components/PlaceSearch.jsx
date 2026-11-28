import { useEffect, useId, useRef, useState } from 'react'
import { MapPin, Search } from 'lucide-react'
import { api } from '../services/api'

/**
 * Text input with Indian place autocomplete (Open-Meteo geocoding via the backend).
 *  - onChange(text): fires as the user types
 *  - onPick({name, admin1, ...}): fires when a suggestion is chosen or Enter is pressed
 */
export default function PlaceSearch({ value, onChange, onPick, placeholder = 'Search city or area…', ariaLabel, icon = 'search', className = '' }) {
  const listId = useId()
  const [text, setText] = useState(value || '')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [searching, setSearching] = useState(false)
  const wrapRef = useRef(null)
  const skipNext = useRef(false)

  useEffect(() => { setText(value || '') }, [value])

  useEffect(() => {
    if (skipNext.current) { skipNext.current = false; return }
    const q = text.trim()
    if (q.length < 2) { setResults([]); return }
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await api.searchLocations(q, ctrl.signal)
        setResults(res.results || [])
        setOpen(true)
        setActive(-1)
      } catch (err) {
        if (err?.name !== 'AbortError') setResults([])
      } finally {
        setSearching(false)
      }
    }, 300)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [text])

  useEffect(() => {
    const close = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const label = (p) => [p.name, p.admin1].filter(Boolean).join(', ')

  const pick = (place) => {
    skipNext.current = true
    setText(place.name)
    setOpen(false)
    setResults([])
    onChange?.(place.name)
    onPick?.(place)
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' && results.length) { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % results.length) }
    else if (e.key === 'ArrowUp' && results.length) { e.preventDefault(); setActive((a) => (a <= 0 ? results.length - 1 : a - 1)) }
    else if (e.key === 'Escape') setOpen(false)
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && active >= 0 && results[active]) pick(results[active])
      else if (text.trim().length >= 2) { setOpen(false); onPick?.({ name: text.trim() }) }
    }
  }

  const Icon = icon === 'pin' ? MapPin : Search
  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
      <input
        type="text" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-label={ariaLabel || placeholder} autoComplete="off"
        className="input pl-10" placeholder={placeholder} value={text}
        onChange={(e) => { setText(e.target.value); onChange?.(e.target.value) }}
        onFocus={() => results.length && setOpen(true)} onKeyDown={onKeyDown}
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute z-30 mt-1.5 max-h-72 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          {results.length === 0 && !searching && (
            <li className="px-3.5 py-2.5 text-sm text-slate-500">No Indian places found. Try a nearby city.</li>
          )}
          {results.map((p, i) => (
            <li
              key={`${p.name}-${p.latitude}-${p.longitude}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(p) }}
              className={`flex cursor-pointer items-center gap-2 px-3.5 py-2.5 text-sm ${i === active ? 'bg-teal-50' : 'hover:bg-slate-50'}`}
            >
              <MapPin className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
              <span className="font-medium text-slate-800">{p.name}</span>
              <span className="truncate text-slate-500">{[p.admin1, p.admin2].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
      <span className="sr-only" aria-live="polite">{searching ? 'Searching places' : ''}</span>
    </div>
  )
}

export { PlaceSearch }
