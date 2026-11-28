import { Link, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import AirQuality from './pages/AirQuality'
import Chat from './pages/Chat'
import Commute from './pages/Commute'
import Dashboard from './pages/Dashboard'
import Indoor from './pages/Indoor'
import Profile from './pages/Profile'
import Recommendations from './pages/Recommendations'

function NotFound() {
  return (
    <div className="card card-pad text-center">
      <h1 className="text-2xl font-extrabold text-slate-900">Page not found</h1>
      <p className="mt-2 text-slate-600">That page doesn't exist.</p>
      <Link to="/" className="btn-primary mt-4">Back to the dashboard</Link>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="air-quality" element={<AirQuality />} />
        <Route path="recommendations" element={<Recommendations />} />
        <Route path="indoor" element={<Indoor />} />
        <Route path="commute" element={<Commute />} />
        <Route path="ask" element={<Chat />} />
        <Route path="profile" element={<Profile />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
