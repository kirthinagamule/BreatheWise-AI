import { Fragment, useEffect, useRef, useState } from 'react'
import { Bot, RotateCcw, SendHorizontal, User } from 'lucide-react'
import AirNote from '../components/AirNote'
import { ErrorBanner, InfoNote, PageHeader, Spinner } from '../components/ui'
import { useApp } from '../context/AppContext'
import { api } from '../services/api'
import { SUGGESTED_QUESTIONS } from '../services/options'

/** Tiny renderer for the plain text Gemini returns: paragraphs, "- " bullets and **bold**. */
function inline(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4
      ? <strong key={i}>{part.slice(2, -2)}</strong>
      : <Fragment key={i}>{part}</Fragment>)
}

function RichText({ text }) {
  const bullet = /^\s*([-*•]|\d+[.)])\s+/
  return (
    <div className="space-y-2 leading-relaxed">
      {text.split(/\n{2,}/).map((block, i) => {
        const lines = block.split('\n').filter((l) => l.trim())
        if (lines.length && lines.every((l) => bullet.test(l))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{inline(l.replace(bullet, ''))}</li>)}
            </ul>
          )
        }
        return (
          <p key={i}>
            {lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}
          </p>
        )
      })}
    </div>
  )
}

function Bubble({ m, onFollowUp, disabled }) {
  const mine = m.role === 'user'
  return (
    <div className={`flex gap-3 ${mine ? 'flex-row-reverse' : ''}`}>
      <span className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${mine ? 'bg-slate-200 text-slate-600' : 'bg-gradient-to-br from-emerald-500 to-sky-500 text-white'}`}>
        {mine ? <User className="h-4 w-4" aria-hidden="true" /> : <Bot className="h-4 w-4" aria-hidden="true" />}
      </span>
      <div className={`max-w-[85%] ${mine ? 'text-right' : ''}`}>
        <div className={`inline-block rounded-2xl px-4 py-3 text-left text-sm ${mine ? 'bg-teal-600 text-white' : 'border border-slate-200 bg-white text-slate-800 shadow-sm'}`}>
          {mine ? <p className="whitespace-pre-wrap">{m.content}</p> : <RichText text={m.content} />}
        </div>
        {!mine && (
          <p className="mt-1.5 text-xs text-slate-500">
            {m.usedLive
              ? <>Used live data{m.info?.station ? <> from <strong>{m.info.station}</strong></> : null}.</>
              : 'General guidance: no live reading was referenced.'}
          </p>
        )}
        {!mine && m.followUps?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {m.followUps.map((q) => (
              <button key={q} type="button" disabled={disabled} onClick={() => onFollowUp(q)}
                className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-600 transition hover:border-teal-500 hover:text-teal-700 disabled:opacity-50">
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function Chat() {
  const { city, air, profile } = useApp()
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const endRef = useRef(null)

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, loading])

  // Same compact shape the API uses, built from the dashboard's current snapshot.
  const airInfo = air && {
    aqi: air.aqi, place: air.place, station: air.station?.name,
    observed_at: air.observed_at, status: air.status, reason: air.aqi_unavailable_reason,
  }

  const send = async (text) => {
    const message = text.trim()
    if (!message || loading) return
    const history = messages.slice(-10).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }))
    setMessages((prev) => [...prev, { role: 'user', content: message }])
    setInput('')
    setLoading(true)
    setError(null)
    try {
      const res = await api.chat({
        message, city, history,
        profile: profile ? {
          city: profile.city, household_type: profile.household_type, has_children: profile.has_children,
          has_elderly: profile.has_elderly, travel_preference: profile.travel_preference,
          pollution_concerns: profile.pollution_concerns, outdoor_activities: profile.outdoor_activities,
        } : undefined,
      })
      setMessages((prev) => [...prev, {
        role: 'assistant', content: res.reply, usedLive: res.used_live_data,
        info: res.air_quality, followUps: res.follow_up_questions,
      }])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = (e) => { e.preventDefault(); send(input) }
  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input) }
  }
  const lastQuestion = [...messages].reverse().find((m) => m.role === 'user')?.content

  return (
    <>
      <PageHeader title="Ask BreatheWise" subtitle="Ask about walks, family safety, PM2.5, indoor air or your commute. Answers use live readings for your city when they exist.">
        {messages.length > 0 && (
          <button type="button" className="btn-ghost" onClick={() => { setMessages([]); setError(null) }}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />New chat
          </button>
        )}
      </PageHeader>

      <div className="mb-4">
        {city
          ? <AirNote info={airInfo} />
          : <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              No city selected, so answers will be general guidance. Search for a city at the top to include live air quality.
            </p>}
      </div>

      <div className="card flex min-h-[420px] flex-col">
        <div className="flex-1 space-y-5 p-4 sm:p-6" aria-live="polite">
          {messages.length === 0 && (
            <div className="py-6 text-center">
              <p className="font-bold text-slate-900">Try one of these</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button key={q} type="button" onClick={() => send(q)}
                    className="rounded-full border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:border-teal-500 hover:text-teal-700">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <Bubble key={i} m={m} onFollowUp={send} disabled={loading || i !== messages.length - 1} />
          ))}
          {loading && <Spinner label="BreatheWise is thinking…" className="pl-11" />}
          {error && (
            <div className="pl-11">
              <ErrorBanner message={error} onRetry={lastQuestion ? () => { setMessages((p) => p.slice(0, -1)); send(lastQuestion) } : undefined} />
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-slate-100 p-3 sm:p-4">
          <label htmlFor="chat-input" className="sr-only">Your question</label>
          <textarea
            id="chat-input" rows={1} maxLength={1000} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKeyDown}
            placeholder="Ask a question… (Enter to send, Shift+Enter for a new line)"
            className="input max-h-32 min-h-[44px] flex-1 resize-y"
          />
          <button type="submit" className="btn-primary h-[44px] shrink-0 px-4" disabled={loading || !input.trim()} aria-label="Send message">
            <SendHorizontal className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
      <InfoNote className="mt-3">
        BreatheWise AI shares general information. It cannot diagnose conditions or promise protection from pollution. If you feel unwell, speak to a doctor; in an emergency call 112.
      </InfoNote>
    </>
  )
}
