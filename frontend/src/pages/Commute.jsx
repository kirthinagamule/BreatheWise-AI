import { useEffect, useState } from 'react'
import { ArrowDown, Leaf, Route as RouteIcon, ShieldAlert } from 'lucide-react'
import AirNote from '../components/AirNote'
import PlaceSearch from '../components/PlaceSearch'
import { BasisBadge, ErrorBanner, InfoNote, PageHeader, Select, Spinner, Toggle } from '../components/ui'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'
import { COMMUTES } from '../services/options'

const SUIT = {
  recommended: { label: 'Recommended', cls: 'bg-emerald-100 text-emerald-800' },
  good: { label: 'Good option', cls: 'bg-teal-100 text-teal-800' },
  situational: { label: 'Depends on the day', cls: 'bg-amber-100 text-amber-900' },
  not_advised_today: { label: 'Not advised today', cls: 'bg-red-100 text-red-800' },
}

export default function Commute() {
  const { city, profile } = useApp()
  const [form, setForm] = useState({ origin: '', destination: '', current_mode: '', days_per_week: 5, can_carpool: false })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const set = (p) => setForm((f) => ({ ...f, ...p }))

  useEffect(() => { if (profile?.travel_preference && !form.current_mode) { /* keep user choice; profile pref is a hint only */ } }, [profile, form.current_mode])

  const submit = async (e) => {
    e.preventDefault()
    if (form.origin.trim().length < 2 || form.destination.trim().length < 2) { setError('Enter both a starting point and a destination.'); return }
    setLoading(true); setError(null); setResult(null)
    try {
      setResult(await api.commute({
        ...form, city, days_per_week: Number(form.days_per_week) || 5,
        has_children: !!profile?.has_children, has_elderly: !!profile?.has_elderly,
      }))
    } catch (err) { setError(err.message) } finally { setLoading(false) }
  }

  const r = result?.result
  return (
    <>
      <PageHeader title="Sustainable Commute Planner" subtitle="Find lower-impact ways to make a regular trip, and which ones suit today's air quality." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <form onSubmit={submit} className="card card-pad space-y-5 self-start" aria-label="Trip details">
          <div>
            <label className="label">Starting point</label>
            <PlaceSearch value={form.origin} onChange={(v) => set({ origin: v })} onPick={(p) => set({ origin: [p.name, p.admin1].filter(Boolean).join(', ') })} icon="pin" placeholder="e.g. Gurugram" ariaLabel="Starting point" />
          </div>
          <div className="flex justify-center text-slate-300"><ArrowDown className="h-5 w-5" aria-hidden="true" /></div>
          <div>
            <label className="label">Destination</label>
            <PlaceSearch value={form.destination} onChange={(v) => set({ destination: v })} onPick={(p) => set({ destination: [p.name, p.admin1].filter(Boolean).join(', ') })} icon="pin" placeholder="e.g. Connaught Place, Delhi" ariaLabel="Destination" />
          </div>
          <Select id="cm-mode" label="How do you usually travel?" value={form.current_mode} onChange={(v) => set({ current_mode: v })} options={COMMUTES.filter((c) => c !== 'Work from home')} placeholder="Select…" />
          <div>
            <label htmlFor="cm-days" className="label">Trips per week</label>
            <input id="cm-days" type="number" min="1" max="7" className="input" value={form.days_per_week} onChange={(e) => set({ days_per_week: e.target.value })} />
          </div>
          <Toggle label="Carpooling is possible" checked={form.can_carpool} onChange={(v) => set({ can_carpool: v })} />
          <p className="text-xs text-slate-500">Air quality used: <strong>{city || 'your starting point'}</strong> (change the city using the search box at the top).</p>
          <button type="submit" className="btn-primary w-full" disabled={loading}><RouteIcon className="h-4 w-4" aria-hidden="true" />{loading ? 'Planning…' : 'Plan my commute'}</button>
        </form>

        <div className="space-y-4" aria-live="polite">
          {loading && <div className="card card-pad"><Spinner label="Checking air quality and asking Gemini… this can take 10–20 seconds." /></div>}
          <ErrorBanner message={error} />
          {!loading && !result && !error && (
            <div className="card card-pad text-sm text-slate-600">
              <p className="font-bold text-slate-900">How it works</p>
              <p className="mt-2">We locate both places, measure the straight-line distance between them (not the road distance), check live air quality, and ask Gemini for options. We never invent routes, fares, travel times or emission numbers.</p>
            </div>
          )}
          {r && (
            <>
              <AirNote info={result.air_quality} />
              <div className="card card-pad">
                <h2 className="text-lg font-extrabold text-slate-900">{result.origin?.name || form.origin} → {result.destination?.name || form.destination}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {result.straight_line_distance_km != null
                    ? <>Straight-line distance ≈ <strong className="text-slate-700">{result.straight_line_distance_km} km</strong> (road distance will be longer).</>
                    : 'Distance unavailable: we could not locate one or both places.'}
                </p>
                <p className="mt-3 leading-relaxed text-slate-700">{r.summary}</p>
              </div>
              <ul className="grid gap-3 md:grid-cols-2">
                {r.options.map((o, i) => (
                  <li key={i} className="card card-pad">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`chip ${SUIT[o.suitability]?.cls || 'bg-slate-100 text-slate-700'}`}>{SUIT[o.suitability]?.label || o.suitability}</span>
                      <BasisBadge basis={o.basis} />
                    </div>
                    <h3 className="mt-2 font-bold text-slate-900">{o.mode}</h3>
                    <p className="mt-1 text-sm text-slate-600">{o.why}</p>
                    {o.tips?.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">{o.tips.map((t, j) => <li key={j}>{t}</li>)}</ul>}
                  </li>
                ))}
              </ul>
              {r.trip_chaining_tips?.length > 0 && (
                <div className="card card-pad">
                  <h3 className="font-bold text-slate-900">Combine & reduce trips</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">{r.trip_chaining_tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
                </div>
              )}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="card card-pad flex gap-3"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" /><div><h3 className="font-bold text-slate-900">Limiting exposure on the way</h3><p className="mt-1 text-sm text-slate-600">{r.exposure_note}</p></div></div>
                <div className="card card-pad flex gap-3"><Leaf className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" /><div><h3 className="font-bold text-slate-900">Environmental benefit</h3><p className="mt-1 text-sm text-slate-600">{r.environmental_note}</p></div></div>
              </div>
              <InfoNote>Generated by {result.model}. Check local transport apps for live routes and timings. General information, not medical advice.</InfoNote>
            </>
          )}
        </div>
      </div>
    </>
  )
}
