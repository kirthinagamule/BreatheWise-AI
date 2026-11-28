import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Home, LayoutDashboard, MapPin, Menu, MessageCircle, RefreshCw, Route, Sparkles, UserRound, Wind, X,
} from 'lucide-react'
import PlaceSearch from './PlaceSearch'
import { useApp } from '../context/AppContext'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/air-quality', label: 'Air Quality', icon: Wind },
  { to: '/recommendations', label: 'AI Recommendations', icon: Sparkles },
  { to: '/indoor', label: 'Indoor Air Quality', icon: Home },
  { to: '/commute', label: 'Commute Planner', icon: Route },
  { to: '/ask', label: 'Ask BreatheWise', icon: MessageCircle },
  { to: '/profile', label: 'Profile & Settings', icon: UserRound },
]

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-1">
      <img src="/favicon.svg" alt="" className="h-9 w-9" />
      <div className="leading-tight">
        <p className="text-base font-extrabold tracking-tight text-slate-900">BreatheWise <span className="text-teal-600">AI</span></p>
        <p className="text-[11px] font-medium text-slate-500">Your air quality assistant</p>
      </div>
    </div>
  )
}

function NavList({ onNavigate }) {
  return (
    <nav aria-label="Main" className="mt-6 space-y-1">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to} to={to} end={end} onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
              isActive ? 'bg-teal-50 text-teal-800 ring-1 ring-teal-100' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

export default function Layout() {
  const { city, setCity, refreshAir, airLoading } = useApp()
  const [drawer, setDrawer] = useState(false)
  const { pathname } = useLocation()
  const navigate = useNavigate()

  useEffect(() => { setDrawer(false); window.scrollTo(0, 0) }, [pathname])

  const choose = (place) => {
    setCity(place.name)
    if (pathname !== '/' && pathname !== '/air-quality') navigate('/')
  }

  return (
    <div className="min-h-screen lg:pl-64">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white p-4 lg:flex">
        <Brand />
        <NavList />
        <p className="mt-auto rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
          Air data from OpenAQ. AI guidance by Gemini. General information, not medical advice.
        </p>
      </aside>

      {/* mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between">
              <Brand />
              <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <NavList onNavigate={() => setDrawer(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
            <button type="button" aria-label="Open menu" onClick={() => setDrawer(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <img src="/favicon.svg" alt="" className="h-7 w-7 lg:hidden" />
            <PlaceSearch value={city} onPick={choose} className="min-w-0 flex-1 sm:max-w-md" placeholder="Search an Indian city or area…" ariaLabel="Search city" />
            {city && (
              <span className="hidden items-center gap-1 text-sm font-semibold text-slate-600 md:inline-flex">
                <MapPin className="h-4 w-4 text-teal-600" aria-hidden="true" />{city}
              </span>
            )}
            <button type="button" onClick={refreshAir} disabled={!city || airLoading} className="btn-ghost ml-auto shrink-0 px-3" aria-label="Refresh air quality">
              <RefreshCw className={`h-4 w-4 ${airLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-6xl px-4 pb-8 text-xs text-slate-400 sm:px-6">
          BreatheWise AI · Data: OpenAQ (calculated with the CPCB NAQI method) · AI: Google Gemini
        </footer>
      </div>
    </div>
  )
}
