import { useEffect, useState } from 'react'
import { CheckCircle2, RotateCcw, Save, ServerCog } from 'lucide-react'
import PlaceSearch from '../components/PlaceSearch'
import { ChipSelect, ErrorBanner, InfoNote, PageHeader, Select, Spinner, Toggle } from '../components/ui'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'
import { formatDateTime } from '../services/format'
import { ACTIVITIES, CONCERNS, HOUSEHOLDS, TRAVEL_PREFS } from '../services/options'

const EMPTY = {
  city: '', household_type: '', has_children: false, has_elderly: false,
  travel_preference: '', pollution_concerns: [], outdoor_activities: [],
}

function fromProfile(p) {
  return p ? { ...EMPTY, ...p } : EMPTY
}

function Status({ ok, label }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      <span className={`chip ${ok ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>{ok ? 'Configured' : 'Missing key'}</span>
    </li>
  )
}

export default function Profile() {
  const { city, profile, profileLoaded, saveProfile, setCity } = useApp()
  const [form, setForm] = useState(() => fromProfile(profile))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)
  const [health, setHealth] = useState(null)
  const [healthError, setHealthError] = useState(null)

  const set = (patch) => { setSaved(false); setForm((f) => ({ ...f, ...patch })) }

  // When the saved profile finishes loading, show it. Otherwise start from the selected city.
  useEffect(() => {
    if (profile) setForm(fromProfile(profile))
    else setForm((f) => ({ ...f, city: f.city || city }))
  }, [profile, city])

  useEffect(() => {
    api.health().then(setHealth).catch((e) => setHealthError(e.message))
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true); setError(null); setSaved(false)
    try {
      await saveProfile({
        city: form.city, household_type: form.household_type, has_children: form.has_children,
        has_elderly: form.has_elderly, travel_preference: form.travel_preference,
        pollution_concerns: form.pollution_concerns, outdoor_activities: form.outdoor_activities,
      })
      setSaved(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  if (!profileLoaded) {
    return (
      <>
        <PageHeader title="Profile & Settings" />
        <div className="card card-pad"><Spinner label="Loading your profile…" /></div>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Profile & Settings" subtitle="Save your household details once. They pre-fill recommendations and personalise the chatbot." />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <form onSubmit={submit} className="card card-pad space-y-5" aria-label="Your profile">
          <div>
            <label className="label">Home city</label>
            <PlaceSearch value={form.city} onChange={(v) => set({ city: v })} onPick={(p) => set({ city: p.name })} icon="pin" placeholder="e.g. Delhi, Pune, Lucknow" ariaLabel="Home city" />
          </div>
          <Select id="pf-household" label="Household type" value={form.household_type} onChange={(v) => set({ household_type: v })} options={HOUSEHOLDS} placeholder="Select…" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle label="Children at home" checked={form.has_children} onChange={(v) => set({ has_children: v })} />
            <Toggle label="Elderly at home" checked={form.has_elderly} onChange={(v) => set({ has_elderly: v })} />
          </div>
          <Select id="pf-travel" label="Travel preference" value={form.travel_preference} onChange={(v) => set({ travel_preference: v })} options={TRAVEL_PREFS} placeholder="Select…" />
          <ChipSelect label="Main pollution concerns" options={CONCERNS} selected={form.pollution_concerns} onChange={(v) => set({ pollution_concerns: v })} />
          <ChipSelect label="Outdoor activity preferences" options={ACTIVITIES} selected={form.outdoor_activities} onChange={(v) => set({ outdoor_activities: v })} />

          <ErrorBanner message={error} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className="btn-primary" disabled={saving}>
              <Save className="h-4 w-4" aria-hidden="true" />{saving ? 'Saving…' : 'Save profile'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => { setForm(fromProfile(profile)); setSaved(false); setError(null) }}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />Reset changes
            </button>
            <span role="status" className="text-sm font-semibold text-emerald-700">
              {saved && <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Profile saved</span>}
            </span>
          </div>
          {profile?.updated_at && <p className="text-xs text-slate-500">Last saved {formatDateTime(profile.updated_at)}</p>}
          <InfoNote>
            Your profile is stored by the BreatheWise server against a random id kept in this browser (no login, no personal details needed). Clearing site data starts a fresh profile.
          </InfoNote>
        </form>

        <aside className="space-y-6 self-start">
          <section className="card card-pad" aria-label="Connection status">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900"><ServerCog className="h-5 w-5 text-teal-700" aria-hidden="true" />Connection status</h2>
            {!health && !healthError && <div className="mt-3"><Spinner label="Checking backend…" /></div>}
            {healthError && <div className="mt-3"><ErrorBanner message={healthError} /></div>}
            {health && (
              <>
                <ul className="mt-3 space-y-2">
                  <li className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm">
                    <span className="font-medium text-slate-700">Backend API</span>
                    <span className="chip bg-emerald-100 text-emerald-800">Online</span>
                  </li>
                  <Status ok={health.openaq_configured} label="OpenAQ (live air data)" />
                  <Status ok={health.gemini_configured} label="Gemini (AI)" />
                </ul>
                <p className="mt-3 text-xs text-slate-500">AI model: <code className="rounded bg-slate-100 px-1 py-0.5">{health.gemini_model}</code>. Keys are kept on the server and never shown here.</p>
              </>
            )}
          </section>

          <section className="card card-pad" aria-label="This device">
            <h2 className="text-base font-bold text-slate-900">This device</h2>
            <p className="mt-1 text-sm text-slate-600">Currently showing air quality for <strong>{city || 'no city yet'}</strong>.</p>
            <button type="button" className="btn-ghost mt-3" disabled={!city} onClick={() => setCity('')}>Forget selected city</button>
          </section>
        </aside>
      </div>
    </>
  )
}
