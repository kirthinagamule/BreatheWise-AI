import { useMemo, useState } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { bandFor, dayLabel, localLabel } from '../services/format'

const TEAL = '#0d9488'
const SKY = '#0284c7'
const axis = { fontSize: 11, fill: '#64748b' }

/** Hourly PM2.5 / PM10 (last 48 h). */
export function HourlyChart({ data, height = 260 }) {
  const rows = useMemo(() => data.map((r) => ({ ...r, label: localLabel(r.time_local) })), [data])
  const hasPm10 = rows.some((r) => r.pm10 != null)
  return (
    <div style={{ height }} role="img" aria-label="Hourly PM2.5 and PM10 concentrations">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="pm25fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={TEAL} stopOpacity={0.35} />
              <stop offset="100%" stopColor={TEAL} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis dataKey="label" tick={axis} minTickGap={36} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} />
          <YAxis tick={axis} tickLine={false} axisLine={false} unit="" width={48} />
          <Tooltip formatter={(v, name) => [`${v} µg/m³`, name]} labelFormatter={(l) => `${l} (station time)`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Area type="monotone" dataKey="pm25" name="PM2.5" stroke={TEAL} strokeWidth={2} fill="url(#pm25fill)" connectNulls dot={false} />
          {hasPm10 && <Line type="monotone" dataKey="pm10" name="PM10" stroke={SKY} strokeWidth={2} dot={false} connectNulls />}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Daily averages (last 14 days), bars coloured by NAQI band. */
export function DailyChart({ data, height = 260 }) {
  const hasPm25 = data.some((r) => r.pm25 != null)
  const hasPm10 = data.some((r) => r.pm10 != null)
  const [metric, setMetric] = useState(hasPm25 ? 'pm25' : 'pm10')
  const rows = useMemo(() => data.filter((r) => r[metric] != null).map((r) => ({ ...r, label: dayLabel(r.date) })), [data, metric])
  const limit = metric === 'pm25' ? 60 : 100
  return (
    <div>
      {hasPm25 && hasPm10 && (
        <div className="mb-3 inline-flex rounded-lg border border-slate-200 p-0.5" role="group" aria-label="Pollutant">
          {[['pm25', 'PM2.5'], ['pm10', 'PM10']].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${metric === k ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{l}</button>
          ))}
        </div>
      )}
      <div style={{ height }} role="img" aria-label={`Daily ${metric === 'pm25' ? 'PM2.5' : 'PM10'} averages`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} minTickGap={12} />
            <YAxis tick={axis} tickLine={false} axisLine={false} width={48} />
            <Tooltip
              formatter={(v, _n, item) => [`${v} µg/m³ · sub-index ${item.payload[`${metric}_sub_index`] ?? '—'}`, 'Daily average']}
              labelFormatter={(l) => l}
            />
            <ReferenceLine y={limit} stroke="#64748b" strokeDasharray="5 4"
              label={{ value: `India 24-h standard ${limit}`, position: 'insideTopRight', fontSize: 10, fill: '#64748b' }} />
            <Bar dataKey={metric} radius={[6, 6, 0, 0]} maxBarSize={36}>
              {rows.map((r) => <Cell key={r.date} fill={bandFor(r[`${metric}_sub_index`])?.color || TEAL} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-slate-500">Bar colour = NAQI category of that day's average.</p>
    </div>
  )
}
