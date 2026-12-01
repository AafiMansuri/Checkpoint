import clsx from 'clsx'
import { Clock, Play as PlayIcon, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppState, Suggestion } from '@shared/types'
import { api, Badge, Button, Card, fmtMin, GameImage, Notice } from '../components/ui'

const PRESETS = [20, 45, 90, 180]

export default function Play({ state, initialMinutes }: { state: AppState; initialMinutes: number | null }) {
  const rem = state.usage.remainingMinutes
  const [minutes, setMinutes] = useState<number>(initialMinutes ?? (rem !== null && rem > 5 && rem < 45 ? Math.floor(rem) : 45))
  const [list, setList] = useState<Suggestion[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [launched, setLaunched] = useState<number | null>(null)
  const enriching = state.library.enrichTotal > 0 && state.library.enrichDone < state.library.enrichTotal

  const load = async (m: number) => {
    setLoading(true)
    setList(await api.suggest(m))
    setLoading(false)
  }
  useEffect(() => {
    void load(minutes)
  }, [minutes, state.library.count])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">What should I play?</h1>
        <p className="text-dim">Picks from your own library that fit the time you have.</p>
      </div>

      <Card>
        <div className="text-sm font-semibold">How much time do you have?</div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              onClick={() => setMinutes(p)}
              className={clsx('rounded-full border px-4 py-1.5 text-sm font-medium transition', minutes === p ? 'border-accent bg-accent/15 text-accent' : 'border-line text-dim hover:text-ink')}
            >
              {p === 180 ? '3h+' : fmtMin(p)}
            </button>
          ))}
          {rem !== null && rem > 5 && !PRESETS.includes(Math.floor(rem)) && (
            <button
              onClick={() => setMinutes(Math.floor(rem))}
              className={clsx('rounded-full border px-4 py-1.5 text-sm font-medium transition', minutes === Math.floor(rem) ? 'border-accent bg-accent/15 text-accent' : 'border-line text-dim hover:text-ink')}
            >
              What's left today ({fmtMin(rem)})
            </button>
          )}
        </div>
        <div className="mt-4 flex items-center gap-4">
          <Clock className="h-4 w-4 text-dim" />
          <input type="range" min={10} max={240} step={5} value={Math.min(240, minutes)} onChange={(e) => setMinutes(Number(e.target.value))} className="flex-1 accent-[#4fd1c5]" />
          <div className="w-20 text-right font-semibold tabular-nums">{fmtMin(minutes)}</div>
        </div>
        {rem !== null && minutes > rem && (
          <div className="mt-3 text-sm text-warn">
            {rem > 0 ? `Heads up: that's more than the ${fmtMin(rem)} you have left today.` : "You've reached today's limit. These picks are for next time."}
          </div>
        )}
      </Card>

      {state.library.count === 0 ? (
        <Notice tone="info" title="No library yet">
          {state.library.private ? 'Your Steam game details are private. Make them public to get suggestions.' : 'Sync your library from Settings to get suggestions.'}
        </Notice>
      ) : (
        <>
          {enriching && (
            <div className="flex items-center gap-2 text-xs text-dim">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              Learning about your library: {state.library.enrichDone} of {state.library.enrichTotal} games tagged. Suggestions get better as this finishes.
            </div>
          )}
          <div className={clsx('space-y-3', loading && 'opacity-60')}>
            {list?.map((s, i) => (
              <Card key={s.appId} className="flex gap-5 p-4">
                <GameImage appId={s.appId} className="h-[94px] w-[200px] shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {i === 0 && <Badge tone="accent">Top pick</Badge>}
                    <Badge>{s.style}</Badge>
                    <span className="text-xs text-dim">~{s.fitMinutes[0]}–{s.fitMinutes[1]} min sessions</span>
                  </div>
                  <div className="mt-1.5 truncate text-lg font-semibold">{s.name}</div>
                  <ul className="mt-1 space-y-0.5 text-sm text-dim">
                    {s.reasons.map((r) => <li key={r}>• {r}</li>)}
                  </ul>
                </div>
                <div className="flex shrink-0 flex-col items-end justify-center">
                  <Button
                    onClick={() => {
                      void api.launchGame(s.appId, true)
                      setLaunched(s.appId)
                    }}
                  >
                    <PlayIcon className="h-4 w-4" />{launched === s.appId ? 'Launching…' : 'Play'}
                  </Button>
                </div>
              </Card>
            ))}
            {list && list.length === 0 && <Notice tone="info" title="Nothing fits yet">Try a different amount of time.</Notice>}
          </div>
          {list && list.length > 0 && (
            <div className="text-xs text-dim">
              Session lengths are estimated from each game's Steam tags (roguelikes suit short windows; open-world and story games suit long ones), plus what you've been playing lately.
            </div>
          )}
        </>
      )}
    </div>
  )
}
