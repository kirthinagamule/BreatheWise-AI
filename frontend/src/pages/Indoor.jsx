import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DoorClosed, DoorOpen, Sparkles, Sprout } from 'lucide-react'
import AirNote from '../components/AirNote'
import { BasisBadge, ErrorBanner, InfoNote, PageHeader, Select, Spinner, Toggle } from '../components/ui'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'
import { bandByLabel } from '../services/format'
import { COOKING_FUELS } from '../services/options'

// Static, general guidance (always labelled as such).
const BASICS = [
  { t: 'Ventilation', d: 'Air your home when outdoor air is cleaner. In polluted periods, ventilate in short bursts away from rush hour. Always vent cooking smoke while you cook.' },
  { t: 'HEPA air purifiers', d: 'A true HEPA filter captures fine particles such as PM2.5. Match the purifier\'s CADR to your room size, run it with doors and windows shut, and replace filters on schedule. HEPA does not remove gases unless paired with other media.' },
  { t: 'Damp cleaning', d: 'Wipe surfaces with a damp cloth and use a damp mop. Dry sweeping and feather dusters tend to put settled dust back into the air.' },
  { t: 'Indoor dust', d: 'Reduce dust sources: leave shoes at the door, wash bedding regularly, keep doormats clean, and use a vacuum with a HEPA filter if possible.' },
  { t: 'Cooking smoke', d: 'Use a chimney or exhaust fan and open a window while cooking. Use back burners, keep burners clean and cook with the cleanest fuel available to you (LPG/PNG or induction rather than wood or biomass).' },
  { t: 'Smoking & combustion', d: 'Do not smoke indoors. Avoid unnecessary indoor burning such as incense sticks, mosquito coils and burning rubbish, which add fine particles to indoor air.' },
]

export default function Indoor() {
  const { city, air, profile } = useApp()
  const [form, setForm] = useState({ cooking_fuel: 'LPG', has_purifier: false, has_kitchen_chimney: false, smoking_indoors: false })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const set = (p) => setForm((f) => ({ ...f, ...p }))

  const w = air?.guidance?.windows
  const band = air?.aqi ? bandByLabel(air.aqi.category) : null

  const submit = async (e) => {
    e.preventDefault()
    if (!city) { setError('Pick a city first using the search box at the top.'); return }
    setLoading(true); setError(null); setResult(null)
    try {
      setResult(await api.indoor({
        city, ...form, has_children: !!profile?.has_children, has_elderly: !!profile?.has_elderly,
        concerns: profile?.pollution_concerns || [],
      }))
    } catch (err) { setError(err.message) } finally { setLoading(false) }
  }

  return (
    <>
      <PageHeader title="Indoor Air Quality" subtitle="Practical steps to keep indoor air cleaner, matched to today's outdoor air where we have a live reading." />

      <section className="card card-pad mb-6" aria-label="Windows right now">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold text-slate-900">Windows right now{city ? ` · ${city}` : ''}</h2>
          {w && <BasisBadge basis={air.guidance.basis} />}
        </div>
        {!city && <p className="mt-2 text-sm text-slate-600">Select a city at the top to get window advice based on live outdoor air.</p>}
        {city && !w && <p className="mt-2 text-sm text-slate-600">Loading outdoor air quality…</p>}
        {w && (
          <div className="mt-3 flex items-start gap-3">
            <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: band?.soft || '#f1f5f9', color: band?.text || '#475569' }}>
              {w.state === 'closed' ? <DoorClosed className="h-6 w-6" aria-hidden="true" /> : <DoorOpen className="h-6 w-6" aria-hidden="true" />}
            </span>
            <div>
              <p className="font-bold text-slate-900">{w.headline}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{w.detail}</p>
              {air.aqi && <p className="mt-1 text-xs text-slate-500">Outdoor AQI {air.aqi.value} ({air.aqi.category}) at {air.station?.name}.</p>}
              {!air.aqi && <p className="mt-1 text-xs text-slate-500">{air.guidance.note}</p>}
            </div>
          </div>
        )}
      </section>

      <h2 className="mb-3 text-base font-bold text-slate-900">The essentials <span className="ml-1 align-middle"><BasisBadge basis="general_guidance" /></span></h2>
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {BASICS.map((b) => (
          <article key={b.t} className="card card-pad"><h3 className="font-bold text-slate-900">{b.t}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{b.d}</p></article>
        ))}
      </div>

      <section className="card card-pad mb-6 flex items-start gap-3 border-amber-200 bg-amber-50/50" aria-label="Plants myth">
        <Sprout className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
        <p className="text-sm leading-relaxed text-slate-700"><strong>About houseplants:</strong> plants are nice to have, but they do not reliably purify indoor air at the levels found in real homes. Ventilation at the right times, source control and filtration do far more.</p>
      </section>

      <section className="card card-pad" aria-label="Personalise">
        <h2 className="text-lg font-extrabold text-slate-900">Personalise for your home</h2>
        <p className="mt-1 text-sm text-slate-600">Gemini tailors the tips below using your answers and the live outdoor reading{city ? ` for ${city}` : ''}.</p>
        <form onSubmit={submit} className="mt-4 grid gap-4 md:grid-cols-2">
          <Select id="in-fuel" label="Main cooking fuel" value={form.cooking_fuel} onChange={(v) => set({ cooking_fuel: v })} options={COOKING_FUELS} />
          <div className="grid gap-3">
            <Toggle label="I have an air purifier" checked={form.has_purifier} onChange={(v) => set({ has_purifier: v })} />
            <Toggle label="Kitchen has a chimney / exhaust" checked={form.has_kitchen_chimney} onChange={(v) => set({ has_kitchen_chimney: v })} />
            <Toggle label="Someone smokes indoors" checked={form.smoking_indoors} onChange={(v) => set({ smoking_indoors: v })} />
          </div>
          <div className="md:col-span-2">
            <button type="submit" className="btn-primary" disabled={loading}><Sparkles className="h-4 w-4" aria-hidden="true" />{loading ? 'Working…' : 'Get personalised indoor tips'}</button>
          </div>
        </form>

        <div className="mt-5 space-y-4" aria-live="polite">
          {loading && <Spinner label="Asking Gemini… this can take 10–20 seconds." />}
          <ErrorBanner message={error} />
          {result && (
            <>
              <AirNote info={result.air_quality} />
              <p className="leading-relaxed text-slate-700">{result.result.summary}</p>
              <div className="grid gap-3 md:grid-cols-2">
                {result.result.topics.map((t, i) => (
                  <article key={i} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold text-slate-900">{t.topic}</h3><BasisBadge basis={t.basis} /></div>
                    <p className="mt-2 text-sm text-slate-700">{t.advice}</p>
                    <p className="mt-1.5 text-sm text-slate-500"><span className="font-semibold">Why:</span> {t.why}</p>
                  </article>
                ))}
              </div>
              <InfoNote>{result.result.myth_note}</InfoNote>
              <InfoNote>Generated by {result.model}. General information, not medical advice. Want to know what to do when you travel? <Link to="/commute" className="font-semibold text-teal-700 underline">Plan a commute</Link>.</InfoNote>
            </>
          )}
        </div>
      </section>
    </>
  )
}
