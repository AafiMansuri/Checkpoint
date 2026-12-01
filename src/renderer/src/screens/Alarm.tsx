import { Check, ChevronDown, Save } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EXTENSION_MINUTES, EXTENSION_PHRASE, type AppState } from '@shared/types'
import { api, Button, fmtMin, Input, useNow } from '../components/ui'

/**
 * A calm-but-insistent chime: two soft notes every few seconds, slowly getting a little louder
 * the longer the alarm runs. It stops only when the game closes (or an extension is used).
 */
function useChime(active: boolean, startedAt: number | null) {
  const ctxRef = useRef<AudioContext | null>(null)
  useEffect(() => {
    if (!active) return
    const ctx = ctxRef.current ?? new AudioContext()
    ctxRef.current = ctx
    void ctx.resume()
    const play = () => {
      const elapsed = startedAt ? (Date.now() - startedAt) / 1000 : 0
      const vol = Math.min(0.35, 0.12 + elapsed / 600) // ramps over ~2 minutes
      const notes = [659.25, 523.25] // E5 → C5
      notes.forEach((f, i) => {
        const t = ctx.currentTime + i * 0.28
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        o.type = 'sine'
        o.frequency.value = f
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(vol, t + 0.02)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9)
        o.connect(g).connect(ctx.destination)
        o.start(t)
        o.stop(t + 1)
      })
    }
    play()
    const id = setInterval(play, 4000)
    return () => clearInterval(id)
  }, [active, startedAt])
}

export default function Alarm({ state }: { state: AppState }) {
  const now = useNow(250)
  const { alarm, usage, running } = state
  const active = alarm.phase === 'alarm' || alarm.phase === 'closing'
  useChime(active, alarm.startedAt)
  const [showExtend, setShowExtend] = useState(false)
  const [phrase, setPhrase] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!active) {
      setShowExtend(false)
      setPhrase('')
      setError(null)
    }
  }, [active])

  if (alarm.phase === 'done' || alarm.phase === 'none') {
    return (
      <div className="drag flex h-full flex-col items-center justify-center bg-bg p-10 text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-good/15">
          <Check className="h-12 w-12 text-good" />
        </div>
        <h1 className="mt-6 text-2xl font-bold">Nice stop.</h1>
        <p className="mt-2 max-w-sm text-dim">You played the time you planned. Your progress is waiting for you next time.</p>
      </div>
    )
  }

  const limitLabel = alarm.reason === 'weekly' ? `this week's ${fmtMin(usage.weekLimit)} budget` : `today's ${fmtMin(usage.todayLimit)} limit`
  const closing = alarm.phase === 'closing'
  const msLeft = alarm.closeAt ? Math.max(0, alarm.closeAt - now) : null
  const graceTotal = alarm.closeAt && alarm.startedAt ? alarm.closeAt - alarm.startedAt : 1
  const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`
  const overFor = alarm.startedAt ? now - alarm.startedAt : 0

  const extend = async () => {
    setError(null)
    const r = await api.requestExtension(phrase)
    if (!r.ok) setError(r.error)
  }

  return (
    <div className="drag flex h-full flex-col bg-bg p-8">
      <div className="flex flex-1 flex-col items-center text-center">
        <div className="animate-glow relative mt-2 flex h-28 w-28 items-center justify-center rounded-full border-2 border-warn/60 bg-warn/10">
          <Save className="animate-breathe h-12 w-12 text-warn" />
        </div>
        <h1 className="mt-6 text-3xl font-bold">{closing ? 'Closing your game…' : 'Time to save and quit'}</h1>
        <p className="mt-2 max-w-md text-dim">
          {closing
            ? 'Asking the game to close now, the same as clicking its X. If it shows a save prompt, you can still answer it.'
            : <>You've reached {limitLabel}{running ? <> in <b className="text-ink">{running.name}</b></> : null}. Find a safe spot and save. There's no rush to the next fight.</>}
        </p>

        {msLeft !== null && !closing && (
          <div className="mt-6 w-full max-w-sm">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-dim">Game closes automatically in</span>
              <span className="text-2xl font-bold tabular-nums text-warn">{mmss(msLeft)}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-warn transition-[width] duration-200" style={{ width: `${(msLeft / graceTotal) * 100}%` }} />
            </div>
          </div>
        )}
        {msLeft === null && (
          <div className="mt-6 text-sm text-dim">
            The alarm keeps going until you close the game. <span className="tabular-nums">Over by {mmss(overFor)}</span>
          </div>
        )}
      </div>

      <div className="no-drag mt-6 rounded-xl border border-line bg-panel p-4">
        {usage.extensionsLeftToday > 0 && !closing ? (
          !showExtend ? (
            <button className="flex w-full items-center justify-between text-sm text-dim hover:text-ink" onClick={() => setShowExtend(true)}>
              <span>Need {EXTENSION_MINUTES} more minutes? ({usage.extensionsLeftToday} extension{usage.extensionsLeftToday === 1 ? '' : 's'} left today)</span>
              <ChevronDown className="h-4 w-4" />
            </button>
          ) : (
            <div>
              <div className="text-sm">
                Extensions are for finishing what you're in the middle of. To confirm, type: <b className="text-ink">{EXTENSION_PHRASE}</b>
              </div>
              <div className="mt-3 flex gap-2">
                <Input autoFocus value={phrase} onChange={(e) => setPhrase(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && extend()} placeholder={EXTENSION_PHRASE} onPaste={(e) => e.preventDefault()} />
                <Button variant="secondary" className="shrink-0 whitespace-nowrap" onClick={extend} disabled={phrase.trim().toLowerCase() !== EXTENSION_PHRASE.toLowerCase()}>+{EXTENSION_MINUTES} min</Button>
              </div>
              {error && <div className="mt-2 text-sm text-danger">{error}</div>}
              <div className="mt-2 text-xs text-dim">Extensions used show up on your Home screen and in history.</div>
            </div>
          )
        ) : (
          <div className="text-center text-sm text-dim">{closing ? 'Thanks for your patience.' : "No extensions left today. You've got this. See you tomorrow!"}</div>
        )}
      </div>
    </div>
  )
}
