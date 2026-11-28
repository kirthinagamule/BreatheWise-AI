import { MapPin, Wind } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { POPULAR_CITIES } from '../services/format'
import { ErrorBanner, Spinner } from './ui'

/** Handles the "no city", loading and error states, then renders children(air). */
export default function AirGate({ children }) {
  const { city, setCity, air, airLoading, airError, refreshAir } = useApp()

  if (!city) {
    return (
      <div className="card card-pad text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-100 to-sky-100">
          <Wind className="h-7 w-7 text-teal-700" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-900">Where do you want to check the air?</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Search for an Indian city or area using the box above, or pick one below. We'll fetch real observations from the nearest monitoring station.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {POPULAR_CITIES.map((c) => (
            <button key={c} type="button" onClick={() => setCity(c)}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 transition hover:border-teal-500 hover:text-teal-700">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />{c}
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (airLoading && !air) {
    return (
      <div className="card card-pad" aria-busy="true">
        <Spinner label={`Fetching live observations for ${city}…`} />
        <div className="mt-5 grid gap-4 md:grid-cols-[300px_1fr]">
          <div className="h-36 animate-pulse rounded-2xl bg-slate-100" />
          <div className="space-y-3">
            <div className="h-6 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      </div>
    )
  }

  if (airError) return <ErrorBanner message={airError} onRetry={refreshAir} />
  if (!air) return null
  return (
    <div className={airLoading ? 'opacity-70 transition' : 'transition'} aria-busy={airLoading}>
      {children(air)}
    </div>
  )
}
