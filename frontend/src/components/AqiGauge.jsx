import { BANDS, bandFor } from '../services/format'

const CX = 110
const CY = 108
const R = 88

const point = (frac, r = R) => {
  const a = Math.PI * (1 - frac)
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)]
}
const arc = (f1, f2) => {
  const [x1, y1] = point(f1)
  const [x2, y2] = point(f2)
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

/** Semi-circular 0-500 gauge using the India NAQI bands. */
export default function AqiGauge({ value, category }) {
  const band = bandFor(value)
  const bounds = [0, ...BANDS.map((b) => b.max)]
  const frac = value == null ? null : Math.min(Math.max(value / 500, 0), 1)
  const [mx, my] = frac == null ? [0, 0] : point(frac)

  return (
    <svg viewBox="0 0 220 138" className="mx-auto w-full max-w-[300px]" role="img"
      aria-label={value == null ? 'AQI unavailable' : `AQI ${value}, ${category}`}>
      {BANDS.map((b, i) => (
        <path key={b.label} d={arc(bounds[i] / 500 + 0.004, bounds[i + 1] / 500 - 0.004)}
          fill="none" stroke={b.color} strokeWidth="14" strokeLinecap="butt" opacity={band && band.label !== b.label ? 0.28 : 1} />
      ))}
      {frac != null && <circle cx={mx} cy={my} r="9" fill="#fff" stroke={band.color} strokeWidth="4" />}
      <text x={CX} y={CY - 18} textAnchor="middle" className="fill-slate-900" style={{ fontSize: 46, fontWeight: 800 }}>
        {value == null ? '—' : value}
      </text>
      <text x={CX} y={CY + 6} textAnchor="middle" style={{ fontSize: 13, fontWeight: 700 }} fill={band?.color || '#64748b'}>
        {value == null ? 'No AQI' : category}
      </text>
      <text x={CX - R} y={CY + 24} textAnchor="middle" className="fill-slate-400" style={{ fontSize: 10 }}>0</text>
      <text x={CX + R} y={CY + 24} textAnchor="middle" className="fill-slate-400" style={{ fontSize: 10 }}>500</text>
    </svg>
  )
}
