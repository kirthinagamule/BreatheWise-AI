import { CircleAlert, Info, LoaderCircle, RadioTower, ShieldCheck, TriangleAlert } from 'lucide-react'

export function Spinner({ label = 'Loading', className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 text-sm text-slate-500 ${className}`} role="status">
      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      {label}
    </span>
  )
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-600 sm:text-base">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

export function ErrorBanner({ message, onRetry, tone = 'error' }) {
  if (!message) return null
  const styles = tone === 'warn'
    ? 'border-amber-200 bg-amber-50 text-amber-900'
    : 'border-red-200 bg-red-50 text-red-900'
  const Icon = tone === 'warn' ? TriangleAlert : CircleAlert
  return (
    <div role="alert" className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${styles}`}>
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="flex-1">
        <p>{message}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-2 font-semibold underline underline-offset-2">
            Try again
          </button>
        )}
      </div>
    </div>
  )
}

export function InfoNote({ children, className = '' }) {
  return (
    <p className={`flex items-start gap-2 text-xs leading-relaxed text-slate-500 ${className}`}>
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}

/** Shows whether a piece of advice used live measurements or is general guidance. */
export function BasisBadge({ basis }) {
  const live = basis === 'live_measurement'
  return (
    <span className={`chip ${live ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
      {live ? <RadioTower className="h-3 w-3" aria-hidden="true" /> : <ShieldCheck className="h-3 w-3" aria-hidden="true" />}
      {live ? 'Based on live measurement' : 'General guidance'}
    </span>
  )
}

const STATUS = {
  live: { text: 'Live', cls: 'bg-emerald-100 text-emerald-800' },
  delayed: { text: 'Delayed data', cls: 'bg-amber-100 text-amber-900' },
  stale: { text: 'Outdated', cls: 'bg-red-100 text-red-800' },
  unavailable: { text: 'No recent data', cls: 'bg-slate-200 text-slate-700' },
}

export function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.unavailable
  return (
    <span className={`chip ${s.cls}`}>
      {status === 'live' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" aria-hidden="true" />}
      {s.text}
    </span>
  )
}

export function Toggle({ label, checked, onChange, hint }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
      <span>
        <span className="block text-sm font-semibold text-slate-700">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-teal-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal-600
        after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  )
}

export function Select({ id, label, value, onChange, options, placeholder }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
}

/** Multi-select pills. */
export function ChipSelect({ label, options, selected, onChange }) {
  const toggle = (opt) => onChange(selected.includes(opt) ? selected.filter((s) => s !== opt) : [...selected, opt])
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const on = selected.includes(opt)
          return (
            <button
              key={opt} type="button" aria-pressed={on} onClick={() => toggle(opt)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                on ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
            >
              {opt}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
