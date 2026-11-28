import { RefreshCw } from 'lucide-react'
import AirGate from '../components/AirGate'
import AirHero from '../components/AirHero'
import PollutantCard from '../components/PollutantCard'
import { DailyChart, HourlyChart } from '../components/TrendChart'
import { ErrorBanner, InfoNote, PageHeader, Spinner } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useTrends } from '../hooks/useTrends'
import { formatDateTime, timeAgo } from '../services/format'

function Trends({ city }) {
  const { data, loading, error, reload } = useTrends(city)
  return (
    <section className="grid gap-6 lg:grid-cols-2" aria-label="Historical trends">
      <div className="card card-pad lg:col-span-2">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Hourly trend · last 48 hours</h2>
          <button type="button" onClick={reload} disabled={loading} className="btn-ghost px-3 py-1.5 text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />Reload
          </button>
        </div>
        {loading && !data && <Spinner label="Loading history…" />}
        {error && <ErrorBanner message={error} />}
        {data && !data.available && <p className="mt-2 text-sm text-slate-600">{data.reason || 'No historical data is available for this station.'}</p>}
        {data?.hourly?.length > 0 && <HourlyChart data={data.hourly} />}
        {data?.available && data.hourly.length === 0 && <p className="mt-2 text-sm text-slate-600">No hourly history was returned for this station.</p>}
        {data?.notes && <InfoNote className="mt-3">{data.notes}</InfoNote>}
      </div>
      {data?.daily?.length > 0 && (
        <div className="card card-pad lg:col-span-2">
          <h2 className="mb-3 text-base font-bold text-slate-900">Daily averages · last 14 days</h2>
          <DailyChart data={data.daily} />
        </div>
      )}
    </section>
  )
}

export default function AirQuality() {
  const { city } = useApp()
  return (
    <>
      <PageHeader title="Air Quality" subtitle="Pollutant-by-pollutant readings, history and nearby stations. Nothing here is estimated or simulated." />
      <AirGate>
        {(air) => (
          <div className="space-y-6">
            <AirHero air={air} />

            <section aria-label="All pollutants">
              <h2 className="mb-3 text-base font-bold text-slate-900">All pollutants</h2>
              {air.pollutants.length === 0
                ? <p className="card card-pad text-sm text-slate-600">No recent pollutant readings are available from nearby stations.</p>
                : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {air.pollutants.map((p) => <PollutantCard key={p.parameter} p={p} detailed />)}
                  </div>}
            </section>

            {air.station && <Trends city={city} />}

            <section className="card card-pad" aria-label="Nearby stations">
              <h2 className="mb-1 text-base font-bold text-slate-900">Nearby monitoring stations</h2>
              <p className="mb-3 text-sm text-slate-600">Stations within 25 km listed by OpenAQ. Stations without recent data are not used.</p>
              {air.nearby_stations.length === 0
                ? <p className="text-sm text-slate-500">OpenAQ lists no stations within 25 km.</p>
                : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-sm">
                      <thead className="text-xs uppercase tracking-wide text-slate-500">
                        <tr><th className="py-2 pr-3">Station</th><th className="py-2 pr-3">Distance</th><th className="py-2 pr-3">Pollutants</th><th className="py-2">Last data</th></tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {air.nearby_stations.map((s) => (
                          <tr key={s.id} className={s.id === air.station?.id ? 'bg-teal-50/60' : ''}>
                            <td className="py-2.5 pr-3 font-semibold text-slate-800">
                              {s.name}{s.id === air.station?.id && <span className="chip ml-2 bg-teal-100 text-teal-800">in use</span>}
                              {s.is_monitor && <span className="ml-2 text-xs font-medium text-slate-400">reference monitor</span>}
                            </td>
                            <td className="py-2.5 pr-3">{s.distance_km} km</td>
                            <td className="py-2.5 pr-3 text-slate-600">{s.parameters.join(', ') || '—'}</td>
                            <td className="py-2.5">
                              {s.last_updated_utc ? <>{formatDateTime(s.last_updated_utc)} <span className={s.fresh ? 'text-emerald-700' : 'text-red-700'}>· {s.fresh ? timeAgo(s.last_updated_utc) : `outdated (${timeAgo(s.last_updated_utc)})`}</span></> : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            </section>

            <section className="card card-pad" aria-label="Methodology">
              <h2 className="mb-2 text-base font-bold text-slate-900">How the AQI is calculated</h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600">
                <li>OpenAQ provides pollutant <em>concentrations</em>, not an AQI. We compute the AQI ourselves using the CPCB National AQI method.</li>
                <li>PM2.5, PM10, NO₂, SO₂, NH₃ and Pb use 24-hour averages; O₃ and CO use 8-hour averages. Each needs enough recent hourly data (16 of 24 hours, or 6 of 8).</li>
                <li>The overall AQI is the highest sub-index. A full NAQI needs at least three pollutants including PM2.5 or PM10; otherwise we show a clearly-labelled particulate-only index.</li>
                <li>If the latest reading is older than the freshness limit, we show raw values only and no AQI.</li>
                <li>This is a calculation from open data, not an official CPCB bulletin. Always check official sources for health decisions.</li>
              </ul>
              <InfoNote className="mt-3">{air.source?.note}</InfoNote>
            </section>
          </div>
        )}
      </AirGate>
    </>
  )
}
