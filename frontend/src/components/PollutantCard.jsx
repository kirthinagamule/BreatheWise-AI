import { bandByLabel, timeAgo } from '../services/format'

const INFO = {
  pm25: 'Fine particles (2.5 µm or smaller) from vehicles, burning and industry. They can reach deep into the lungs.',
  pm10: 'Coarser dust and particles from roads, construction and burning.',
  no2: 'A gas mainly from vehicle exhaust and combustion.',
  so2: 'A gas from burning coal and fuel oil.',
  o3: 'Ground-level ozone, formed by sunlight acting on vehicle and industrial emissions.',
  co: 'A gas from incomplete burning of fuel.',
  nh3: 'A gas mostly from agriculture and waste.',
  no: 'A gas from combustion; converts to NO₂ in air.',
  nox: 'Combined nitrogen oxides from combustion.',
}

export default function PollutantCard({ p, detailed = false }) {
  const band = bandByLabel(p.sub_index_category)
  return (
    <div className="card card-pad">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-700">{p.display_name}</h3>
        {band && (
          <span className="chip" style={{ backgroundColor: band.soft, color: band.text }}>{p.sub_index_category}</span>
        )}
      </div>
      <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
        {p.latest_value}
        <span className="ml-1 text-sm font-semibold text-slate-500">{p.units}</span>
      </p>
      <p className="mt-1 text-xs text-slate-500">Latest reading · {timeAgo(p.observed_at_utc) || 'time unknown'}</p>

      {p.avg_value != null ? (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          {p.avg_hours}-hour average <strong className="text-slate-800">{p.avg_value} {p.avg_units}</strong>
          {p.sub_index != null && <> · sub-index <strong className="text-slate-800">{p.sub_index}</strong></>}
        </p>
      ) : (
        p.note && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Not used for AQI: {p.note}.</p>
      )}
      {detailed && INFO[p.parameter] && <p className="mt-3 text-xs leading-relaxed text-slate-500">{INFO[p.parameter]}</p>}
    </div>
  )
}
