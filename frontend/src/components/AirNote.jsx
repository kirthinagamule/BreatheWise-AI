import { RadioTower, ShieldAlert } from 'lucide-react'
import { bandByLabel, formatDateTime } from '../services/format'

/** One-line summary of which air data an AI answer was based on (from the API's compact `air_quality`). */
export default function AirNote({ info, liveUsed }) {
  if (!info) return null
  const aqi = info.aqi
  const band = aqi ? bandByLabel(aqi.category) : null
  if (!aqi) {
    return (
      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p><strong>No live AQI was used.</strong> {info.reason || 'Live data was unavailable.'} The advice below is general guidance only.</p>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-sm text-slate-700">
      <RadioTower className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
      <span>
        Live AQI for <strong>{info.place?.name}</strong>:{' '}
        <strong style={{ color: band?.color }}>{aqi.value} · {aqi.category}</strong>
      </span>
      <span className="text-slate-500">
        {info.station} · {formatDateTime(info.observed_at)}{info.status && info.status !== 'live' ? ` · ${info.status}` : ''}
        {liveUsed === false ? ' · not referenced in this answer' : ''}
      </span>
    </div>
  )
}
