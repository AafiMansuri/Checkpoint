import { Lightbulb } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { HistoryData } from '@shared/types'
import { api, Card, fmtMin } from '../components/ui'

export default function History() {
  const [h, setH] = useState<HistoryData | null>(null)
  useEffect(() => {
    const load = () => void api.getHistory().then(setH)
    load()
    const t = setInterval(load, 15000)
    return () => clearInterval(t)
  }, [])
  if (!h) return null
  const max = Math.max(60, ...h.days.map((d) => d.minutes))
  const total = h.days.reduce((a, d) => a + d.minutes, 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">History</h1>
        <p className="text-dim">{fmtMin(total)} played in the last 14 days.</p>
      </div>
      {h.insight && (
        <Card className="flex items-center gap-3 border-accent/30 bg-accent/5">
          <Lightbulb className="h-5 w-5 shrink-0 text-accent" />
          <div className="text-sm">{h.insight}</div>
        </Card>
      )}
      <Card>
        <div className="mb-4 text-sm font-semibold">Last 14 days</div>
        <div className="flex h-44 items-end gap-2">
          {h.days.map((d) => {
            const date = new Date(d.date + 'T12:00:00')
            return (
              <div key={d.date} className="group flex flex-1 flex-col items-center gap-2">
                <div className="relative flex h-36 w-full items-end">
                  <div className="w-full rounded-t-md bg-accent/70 transition group-hover:bg-accent" style={{ height: `${(d.minutes / max) * 100}%`, minHeight: d.minutes ? 3 : 0 }} />
                  <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-panel2 px-1.5 py-0.5 text-[11px] opacity-0 group-hover:opacity-100">{fmtMin(d.minutes)}</div>
                </div>
                <div className="text-[11px] text-dim">{date.toLocaleDateString(undefined, { weekday: 'narrow' })}<br />{date.getDate()}</div>
              </div>
            )
          })}
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-6">
        <Card>
          <div className="mb-3 text-sm font-semibold">Most played (30 days)</div>
          {h.topGames.length === 0 && <div className="text-sm text-dim">Nothing tracked yet.</div>}
          <div className="space-y-2">
            {h.topGames.map((g) => (
              <div key={g.appId} className="flex justify-between text-sm">
                <span className="truncate">{g.name}</span>
                <span className="tabular-nums text-dim">{fmtMin(g.minutes)}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <div className="mb-3 text-sm font-semibold">Recent sessions</div>
          {h.sessions.length === 0 && <div className="text-sm text-dim">Sessions appear here once you play something.</div>}
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {h.sessions.map((s) => (
              <div key={s.id} className="flex justify-between gap-3 text-sm">
                <span className="truncate">{s.name}{s.simulated && <span className="text-dim"> (sim)</span>}</span>
                <span className="shrink-0 tabular-nums text-dim">
                  {new Date(s.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} {new Date(s.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} · {fmtMin(((s.end ?? Date.now()) - s.start) / 60000)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
