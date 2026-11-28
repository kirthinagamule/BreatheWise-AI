// Small formatting helpers + AQI band colours (India NAQI categories).
export const BANDS = [
  { max: 50, label: 'Good', color: '#16a34a', soft: '#dcfce7', text: '#166534' },
  { max: 100, label: 'Satisfactory', color: '#65a30d', soft: '#ecfccb', text: '#3f6212' },
  { max: 200, label: 'Moderate', color: '#ca8a04', soft: '#fef9c3', text: '#854d0e' },
  { max: 300, label: 'Poor', color: '#ea580c', soft: '#ffedd5', text: '#9a3412' },
  { max: 400, label: 'Very Poor', color: '#dc2626', soft: '#fee2e2', text: '#991b1b' },
  { max: 500, label: 'Severe', color: '#7f1d1d', soft: '#fecaca', text: '#7f1d1d' },
]

export function bandFor(value) {
  if (value === null || value === undefined) return null
  return BANDS.find((b) => value <= b.max) || BANDS[BANDS.length - 1]
}

export function bandByLabel(label) {
  return BANDS.find((b) => b.label === label) || null
}

export function formatDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
  }).format(d) + ' IST'
}

export function timeAgo(iso) {
  if (!iso) return ''
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (Number.isNaN(mins)) return ''
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const h = Math.floor(mins / 60)
  if (h < 48) return `${h} h ago`
  return `${Math.floor(h / 24)} days ago`
}

/** "2026-11-25T18:00:00+05:30" -> "25 Nov, 18:00" (station-local clock). */
export function localLabel(localIso) {
  if (!localIso) return ''
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const m = Number(localIso.slice(5, 7)) - 1
  return `${Number(localIso.slice(8, 10))} ${months[m] || ''}, ${localIso.slice(11, 16)}`
}

export function dayLabel(dateStr) {
  if (!dateStr) return ''
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${Number(dateStr.slice(8, 10))} ${months[Number(dateStr.slice(5, 7)) - 1] || ''}`
}

export const POPULAR_CITIES = ['Delhi', 'Mumbai', 'Bengaluru', 'Kolkata', 'Chennai', 'Hyderabad', 'Pune', 'Ahmedabad']
