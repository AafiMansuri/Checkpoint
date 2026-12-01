import { Check, ChevronDown, Save } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EXTENSION_MINUTES, EXTENSION_PHRASE, type AppState } from '@shared/types'
import { api, Button, fmtMin, Input, SegmentBar, Tokens, useNow } from '../components/ui'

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

const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`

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
      <div className="drag flex h-full flex-col items-center justify-center bg-void p-10 text-center">
        <div className="cut flex h-24 w-24 items-center justify-center bg-volt text-void shadow-volt">
          <Check className="h-12 w-12" strokeWidth={3} />
        </div>
        <div className="label mt-8 text-volt">Progress saved</div>
        <h1 className="mt-2 font-display text-4xl font-bold uppercase">Nice stop.</h1>
        <p className="mt-3 max-w-sm text-[15px] text-mute">You played the time you planned. Your game will be right where you left it.</p>
      </div>
    )
  }

  const limitLabel = alarm.reason === 'weekly' ? `this week's ${fmtMin(usage.weekLimit)} budget` : `tonight's ${fmtMin(usage.todayLimit)} limit`
  const closing = alarm.phase === 'closing'
  const msLeft = alarm.closeAt ? Math.max(0, alarm.closeAt - now) : null
  const graceTotal = alarm.closeAt && alarm.startedAt ? alarm.closeAt - alarm.startedAt : 1
  const overFor = alarm.startedAt ? now - alarm.startedAt : 0
  const total = state.settings.limits.extensionsPerDay
  const phraseOk = phrase.trim().toLowerCase() === EXTENSION_PHRASE.toLowerCase()

  const extend = async () => {
    setError(null)
    const r = await api.requestExtension(phrase)
    if (!r.ok) setError(r.error)
  }

  return (
    <div className="drag relative flex h-full flex-col overflow-hidden bg-void">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(500px_300px_at_50%_0%,rgba(255,59,107,0.16),transparent)]" />
      <div className="stripes relative flex h-8 items-center justify-between bg-hot/10 px-6">
        <span className="label text-hot">Checkpoint · Limit reached</span>
        <span className="label text-hot/70 tnum">+{mmss(overFor)}</span>
      </div>

      <div className="relative flex flex-1 flex-col items-center px-10 pt-9 text-center">
        <div className="animate-pulse-ring cut flex h-20 w-20 items-center justify-center bg-hot/15 text-hot">
          <Save className="h-9 w-9" />
        </div>
        <h1 className="mt-6 font-display text-[40px] font-bold uppercase leading-none">{closing ? 'Closing game' : 'Save & quit'}</h1>
        <p className="mt-3 max-w-md text-[15px] leading-relaxed text-mute">
          {closing
            ? 'Asking the game to close now, the same as clicking its X. If it shows a save prompt, you can still answer it.'
            : <>You've reached {limitLabel}{running ? <> in <b className="text-ink">{running.name}</b></> : null}. Find a safe spot and save. No rush into the next fight.</>}
        </p>

        {msLeft !== null && !closing && (
          <div className="mt-7 w-full max-w-sm">
            <div className="label text-faint">Game closes in</div>
            <div className="font-display text-6xl font-bold text-hot tnum">{mmss(msLeft)}</div>
            <SegmentBar className="mt-3" value={msLeft / graceTotal} segments={20} tone="hot" height="h-3" />
          </div>
        )}
        {msLeft === null && <div className="mt-7 text-sm text-mute">The chime keeps going until you close the game.</div>}
      </div>

      <div className="no-drag relative m-5 mt-6">
        {usage.extensionsLeftToday > 0 && !closing ? (
          !showExtend ? (
            <button className="cut-sm flex w-full items-center justify-between bg-panel px-4 py-3 text-sm text-mute transition hover:bg-raise hover:text-ink" onClick={() => setShowExtend(true)}>
              <span className="flex items-center gap-3">
                <Tokens total={total} left={usage.extensionsLeftToday} />
                Need {EXTENSION_MINUTES} more minutes to finish up?
              </span>
              <ChevronDown className="h-4 w-4" />
            </button>
          ) : (
            <div className="cut-sm bg-panel p-4">
              <div className="text-sm text-mute">
                Extensions are for finishing what you're in the middle of. To confirm, type <b className="text-ink">{EXTENSION_PHRASE}</b>
              </div>
              <div className="mt-3 flex gap-2">
                <Input autoFocus value={phrase} onChange={(e) => setPhrase(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && extend()} placeholder={EXTENSION_PHRASE} onPaste={(e) => e.preventDefault()} />
                <Button variant="plasma" className="shrink-0 whitespace-nowrap" onClick={extend} disabled={!phraseOk}>+{EXTENSION_MINUTES} min</Button>
              </div>
              {error && <div className="mt-2 text-sm text-hot">{error}</div>}
              <div className="mt-2 flex items-center gap-2 text-xs text-faint">
                <Tokens total={total} left={usage.extensionsLeftToday} /> {usage.extensionsLeftToday} of {total} left today · shown on your Home screen
              </div>
            </div>
          )
        ) : (
          <div className="py-3 text-center label text-faint">{closing ? 'Thanks for your patience' : 'No extensions left today · see you tomorrow'}</div>
        )}
      </div>
    </div>
  )
}
