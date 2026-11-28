// All communication with the FastAPI backend lives here.
// Dev: Vite proxies /api -> http://127.0.0.1:8000 (see vite.config.js).
// Production: set VITE_API_BASE_URL to your Render URL.
const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(message, status = 0, code = 'error') {
    super(message)
    this.status = status
    this.code = code
  }
}

function safeStorage() {
  try { return window.localStorage } catch { return null }
}

/** A random id per browser so each visitor gets their own saved profile (no login). */
export function getProfileId() {
  const store = safeStorage()
  let id = store?.getItem('bw_profile_id')
  if (!id) {
    const rand = (crypto?.randomUUID?.() || `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, '')
    id = `bw-${rand}`.slice(0, 60)
    try { store?.setItem('bw_profile_id', id) } catch { /* private mode: id lasts for this session only */ }
  }
  return id
}

function messageFrom(data, status) {
  if (data && typeof data.detail === 'string') return data.detail
  if (data && Array.isArray(data.detail) && data.detail[0]?.msg) return `Invalid input: ${data.detail[0].msg}`
  return `The server returned an error (HTTP ${status}).`
}

async function request(path, { method = 'GET', body, params, signal } = {}) {
  const query = params
    ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString()
    : ''
  const headers = { 'X-Profile-Id': getProfileId() }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let res
  try {
    res = await fetch(`${BASE}/api${path}${query}`, {
      method, headers, signal, body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    throw new ApiError(
      "Can't reach the BreatheWise server. Make sure the backend is running (uvicorn on port 8000) and try again.",
      0, 'network',
    )
  }
  let data = null
  try { data = await res.json() } catch { /* non-JSON body */ }
  if (!res.ok) throw new ApiError(messageFrom(data, res.status), res.status, data?.code)
  return data
}

export const api = {
  health: () => request('/health'),
  searchLocations: (q, signal) => request('/locations/search', { params: { q }, signal }),
  airQuality: (city, refresh = false) => request('/air-quality', { params: { city, refresh: refresh ? 'true' : undefined } }),
  trends: (city, refresh = false) => request('/air-quality/trends', { params: { city, refresh: refresh ? 'true' : undefined } }),
  recommendations: (body) => request('/recommendations', { method: 'POST', body }),
  indoor: (body) => request('/indoor', { method: 'POST', body }),
  commute: (body) => request('/commute', { method: 'POST', body }),
  chat: (body) => request('/chat', { method: 'POST', body }),
  getProfile: () => request('/profile'),
  saveProfile: (body) => request('/profile', { method: 'POST', body }),
}
