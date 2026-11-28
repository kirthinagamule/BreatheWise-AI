import { useEffect, useState } from 'react'
import { Save, Sparkles } from 'lucide-react'
import AirNote from '../components/AirNote'
import PlaceSearch from '../components/PlaceSearch'
import { BasisBadge, ChipSelect, ErrorBanner, InfoNote, PageHeader, Select, Spinner, Toggle } from '../components/ui'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'
import { ACTIVITIES, COMMUTES, CONCERNS, HOUSEHOLDS } from '../services/options'

const PRIORITY = {
  high: { label: 'High priority', cls: 'bg-red-100 text-red-800' },
  medium: { label: 'Medium', cls: 'bg-amber-100 text-amber-900' },
  low: { label: 'Nice to do', cls: 'bg-sky-100 text-sky-800' },
}
const ORDER = { high: 0, medium: 1, low: 2 }

export default function Recommendations() {
  const { city, setCity, profile, saveProfile } = useApp()
  const [form, setForm] = useState({
    city, household_type: HOUSEHOLDS[2], has_children: false, has_elderly: false,
    commute_method: '', outdoor_activities: [], concerns: [],
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [saved, setSaved] = useState(false)

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  // Pre-fill from the saved profile and the globally selected city.
  useEffect(() => { set({ city }) }, [city])
  useEffect(() => {
    if (!profile) return
    set({
      household_type: profile.household_type || HOUSEHOLDS[2],
      has_children: !!profile.has_children, has_elderly: !!profile.has_elderly,
      commute_method: profile.travel_preference || '',
      outdoor_activities: profile.outdoor_activities || [], concerns: profile.pollution_concerns || [],
    })
  }, [profile])

  const submit = async (e) => {
    e.preventDefault()
    if (form.city.trim().length < 2) { setError('Please enter your city or area first.'); return }
    setLoading(true); setError(null); setResult(null); setSaved(false)
    try {
      setResult(await api.recommendations(form))
      if (form.city.trim() !== city) setCity(form.city.trim())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const saveToProfile = async () => {
    try {
      await saveProfile({
        city: form.city, household_type: form.household_type, has_children: form.has_children, has_elderly: form.has_elderly,
        travel_preference: form.commute_method, pollution_concerns: form.concerns, outdoor_activities: form.outdoor_activities,
      })
      setSaved(true)
    } catch (err) { setError(err.message) }
  }

  const recs = result ? [...result.result.recommendations].sort((a, b) => ORDER[a.priority] - ORDER[b.priority]) : []

  return (
    <>
      <PageHeader title="AI Recommendations" subtitle="Tell us about your household and routine. Gemini combines that with live measurements for your area." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <form onSubmit={submit} className="card card-pad space-y-5 self-start" aria-label="Household details">
          <div>
            <label className="label" htmlFor="rec-city">Location</label>
            <PlaceSearch value={form.city} onChange={(v) => set({ city: v })} onPick={(p) => set({ city: p.name })} icon="pin" placeholder="e.g. Delhi, Pune, Lucknow" ariaLabel="Location" />
          </div>
          <Select id="rec-household" label="Household type" value={form.household_type} onChange={(v) => set({ household_type: v })} options={HOUSEHOLDS} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <Toggle label="Children at home" checked={form.has_children} onChange={(v) => set({ has_children: v })} />
            <Toggle label="Elderly at home" checked={form.has_elderly} onChange={(v) => set({ has_elderly: v })} />
          </div>
          <Select id="rec-commute" label="Daily commute" value={form.commute_method} onChange={(v) => set({ commute_method: v })} options={COMMUTES} placeholder="Select…" />
          <ChipSelect label="Outdoor activities" options={ACTIVITIES} selected={form.outdoor_activities} onChange={(v) => set({ outdoor_activities: v })} />
          <ChipSelect label="Main concerns (optional)" options={CONCERNS} selected={form.concerns} onChange={(v) => set({ concerns: v })} />
          <button type="submit" className="btn-primary w-full" disabled={loading}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />{loading ? 'Working…' : 'Get my recommendations'}
          </button>
        </form>

        <div className="space-y-4" aria-live="polite">
          {loading && (
            <div className="card card-pad"><Spinner label="Fetching live air quality and asking Gemini… this can take 10–20 seconds." /></div>
          )}
          <ErrorBanner message={error} />
          {!loading && !result && !error && (
            <div className="card card-pad text-sm text-slate-600">
              <p className="font-bold text-slate-900">What you'll get</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>Prioritised actions with the reason and expected benefit.</li>
                <li>A clear tag on each item: <BasisBadge basis="live_measurement" /> or <BasisBadge basis="general_guidance" />.</li>
                <li>If no live reading exists for your area, you'll be told, and only general guidance is given.</li>
              </ul>
            </div>
          )}
          {result && (
            <>
              <AirNote info={result.air_quality} />
              <div className="card card-pad">
                <h2 className="text-lg font-extrabold text-slate-900">Your summary</h2>
                <p className="mt-2 leading-relaxed text-slate-700">{result.result.summary}</p>
                <p className="mt-2 text-sm text-slate-500">{result.result.data_basis_note}</p>
              </div>
              <ol className="space-y-3">
                {recs.map((r, i) => (
                  <li key={i} className="card card-pad">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`chip ${PRIORITY[r.priority]?.cls}`}>{PRIORITY[r.priority]?.label}</span>
                      <BasisBadge basis={r.basis} />
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-900">{r.action}</h3>
                    <dl className="mt-2 space-y-1.5 text-sm">
                      <div><dt className="inline font-semibold text-slate-700">Why: </dt><dd className="inline text-slate-600">{r.reason}</dd></div>
                      <div><dt className="inline font-semibold text-slate-700">Expected benefit: </dt><dd className="inline text-slate-600">{r.expected_benefit}</dd></div>
                    </dl>
                  </li>
                ))}
              </ol>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn-ghost" onClick={saveToProfile}><Save className="h-4 w-4" aria-hidden="true" />Save these answers to my profile</button>
                {saved && <span className="text-sm font-semibold text-emerald-700">Saved to your profile ✓</span>}
              </div>
              <InfoNote>Generated by {result.model}. General information, not medical advice, and no guarantee of protection from pollution.</InfoNote>
            </>
          )}
        </div>
      </div>
    </>
  )
}
