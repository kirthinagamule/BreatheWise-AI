import { Link } from 'react-router-dom'
import { ArrowRight, Home, MessageCircle, Route, Sparkles } from 'lucide-react'
import AirGate from '../components/AirGate'
import AirHero from '../components/AirHero'
import PollutantCard from '../components/PollutantCard'
import { HourlyChart } from '../components/TrendChart'
import { InfoNote, PageHeader, Spinner } from '../components/ui'
import { useApp } from '../context/AppContext'
import { useTrends } from '../hooks/useTrends'

const ACTIONS = [
  { to: '/recommendations', icon: Sparkles, title: 'Personal recommendations', text: 'AI advice for your household and routine.' },
  { to: '/indoor', icon: Home, title: 'Indoor air', text: 'Windows, purifiers, dust and cooking smoke.' },
  { to: '/commute', icon: Route, title: 'Commute planner', text: 'Cleaner, lower-impact ways to travel.' },
  { to: '/ask', icon: MessageCircle, title: 'Ask BreatheWise', text: 'Chat about PM2.5, walks, and family safety.' },
]

function TrendPreview({ city }) {
  const { data, loading, error } = useTrends(city)
  return (
    <section className="card card-pad" aria-label="Recent trend">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">Last 24 hours · PM2.5 & PM10</h2>
        <Link to="/air-quality" className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700 hover:underline">
          Full details <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      {loading && !data && <Spinner label="Loading history…" />}
      {error && <p className="text-sm text-slate-500">History unavailable: {error}</p>}
      {data && !data.available && <p className="text-sm text-slate-500">{data.reason || 'No historical data is available for this station.'}</p>}
      {data?.available && data.hourly.length > 0 && <HourlyChart data={data.hourly.slice(-24)} height={220} />}
      {data?.available && data.hourly.length === 0 && <p className="text-sm text-slate-500">No hourly history returned for this station.</p>}
    </section>
  )
}

export default function Dashboard() {
  const { city } = useApp()
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Real observations from the nearest monitoring station, turned into clear guidance." />
      <AirGate>
        {(air) => (
          <div className="space-y-6">
            <AirHero air={air} />

            {air.pollutants.length > 0 && (
              <section aria-label="Pollutants">
                <h2 className="mb-3 text-base font-bold text-slate-900">Pollutants measured here</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {air.pollutants.slice(0, 6).map((p) => <PollutantCard key={p.parameter} p={p} />)}
                </div>
                {air.pollutants.length > 6 && (
                  <Link to="/air-quality" className="mt-3 inline-block text-sm font-semibold text-teal-700 hover:underline">
                    See all {air.pollutants.length} pollutants
                  </Link>
                )}
              </section>
            )}

            {air.station && <TrendPreview city={city} />}

            <section aria-label="Next steps">
              <h2 className="mb-3 text-base font-bold text-slate-900">Take action</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {ACTIONS.map(({ to, icon: Icon, title, text }) => (
                  <Link key={to} to={to} className="card card-pad group transition hover:-translate-y-0.5 hover:border-teal-300">
                    <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                    <p className="font-bold text-slate-900">{title}</p>
                    <p className="mt-1 text-sm text-slate-600">{text}</p>
                  </Link>
                ))}
              </div>
            </section>
            <InfoNote>{air.methodology}</InfoNote>
          </div>
        )}
      </AirGate>
    </>
  )
}
