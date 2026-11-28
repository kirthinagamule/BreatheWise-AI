import { Building2, Clock, DoorClosed, DoorOpen, Footprints, Radio } from 'lucide-react'
import AqiGauge from './AqiGauge'
import { BasisBadge, InfoNote, StatusBadge } from './ui'
import { bandByLabel, formatDateTime, timeAgo } from '../services/format'

function Guidance({ icon: Icon, title, headline, detail, tone }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
        <Icon className="h-4 w-4" aria-hidden="true" />{title}
      </p>
      <p className="mt-1.5 font-bold text-slate-900" style={tone ? { color: tone } : undefined}>{headline}</p>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">{detail}</p>
    </div>
  )
}

/** Main AQI summary card: gauge, status, station/source/timestamp and rule-based guidance. */
export default function AirHero({ air }) {
  const aqi = air.aqi
  const band = aqi ? bandByLabel(aqi.category) : null
  const st = air.station
  const g = air.guidance
  const closed = g?.windows?.state === 'closed'

  return (
    <section className="card card-pad" aria-label="Current air quality">
      <div className="grid gap-6 md:grid-cols-[minmax(0,300px)_1fr] md:items-center">
        <div>
          <AqiGauge value={aqi?.value ?? null} category={aqi?.category} />
          {aqi && (
            <p className="mt-1 text-center text-xs text-slate-500">
              Main pollutant: <strong className="text-slate-700">{aqi.dominant_display}</strong>
              {!aqi.official && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">PM-only index</span>}
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-extrabold text-slate-900">
              {air.place?.name}{air.place?.admin1 ? <span className="font-semibold text-slate-500">, {air.place.admin1}</span> : null}
            </h2>
            <StatusBadge status={air.status} />
            {band && <span className="chip" style={{ backgroundColor: band.soft, color: band.text }}>{aqi.category}</span>}
          </div>

          <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div><dt className="sr-only">Monitoring station</dt>
                <dd>{st ? <><strong>{st.name}</strong>{st.locality ? `, ${st.locality}` : ''} <span className="text-slate-500">· {st.distance_km} km from centre</span></> : <span className="text-slate-500">No station with recent data</span>}</dd></div>
            </div>
            <div className="flex items-start gap-2">
              <Radio className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div><dt className="sr-only">Data source</dt>
                <dd>Source: <strong>{air.source?.name}</strong>{st?.provider ? <span className="text-slate-500"> via {st.provider}</span> : null}</dd></div>
            </div>
            <div className="flex items-start gap-2 sm:col-span-2">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div><dt className="sr-only">Last updated</dt>
                <dd>Observation: <strong>{formatDateTime(air.observed_at)}</strong>
                  {air.observed_at && <span className="text-slate-500"> ({timeAgo(air.observed_at)})</span>}
                  <span className="text-slate-400"> · fetched {timeAgo(air.fetched_at)}{air.cached ? ' (cached)' : ''}</span></dd></div>
            </div>
          </dl>

          {(air.status !== 'live' || !aqi) && (
            <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${air.status === 'delayed' ? 'bg-amber-50 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>
              {aqi ? air.status_message : (air.aqi_unavailable_reason || air.status_message)}
            </p>
          )}
          {aqi && <InfoNote className="mt-3">{aqi.note}</InfoNote>}
        </div>
      </div>

      {g && (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-800">What this means today</h3>
            <BasisBadge basis={g.basis} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Guidance icon={Footprints} title="Outdoor activity" headline={g.outdoor.headline} detail={g.outdoor.detail} tone={band?.color} />
            <Guidance icon={closed ? DoorClosed : DoorOpen} title="Windows & ventilation" headline={g.windows.headline} detail={g.windows.detail} tone={band?.color} />
          </div>
          <InfoNote className="mt-3">{g.note}{/medical advice/i.test(g.note || '') ? '' : ' Not medical advice.'}</InfoNote>
        </div>
      )}
    </section>
  )
}
