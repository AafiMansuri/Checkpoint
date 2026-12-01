import clsx from 'clsx'
import { Lightbulb } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { HistoryData } from '@shared/types'
import { api, fmtMin, GameArt, Label, PageTitle } from '../components/ui'

export default function History() {
  const [h, setH] = useState<HistoryData | null>(null)
  useEffect(() => {
    const load = () => void api.getHistory().then(setH)
    load()
    const t = setInterval(load, 15000)
    return () => clearInterval(t)
  }, [])
  if (!h) return null

  const total = h.days.reduce((a, d) => a + d.minutes, 0)
  const played = h.days.filter((d) => d.minutes > 0).length
  const longest = h.sessions.reduce((a, s) => Math.max(a, ((s.end ?? Date.now()) - s.start) / 60000), 0)
  const max = Math.max(60, ...h.days.map((d) => d.minutes))
  const rows = 10
  const topMax = Math.max(1, ...h.topGames.map((g) => g.minutes))

  return (
    <div>
      <PageTitle
        kicker="Last 14 days"
        title="Logbook"
        sub={
          <span className="flex flex-wrap gap-x-6 gap-y-1">
            <Stat k="Played" v={fmtMin(total)} />
            <Stat k="Days played" v={`${played}/14`} />
            <Stat k="Avg on a game day" v={fmtMin(played ? total / played : 0)} />
            <Stat k="Longest session" v={fmtMin(longest)} />
          </span>
        }
      />

      {h.insight && (
        <div className="cut-sm mb-8 flex items-center gap-3 bg-plasma/10 px-4 py-3 text-[15px]">
          <Lightbulb className="h-4 w-4 shrink-0 text-plasma" />
          {h.insight}
        </div>
      )}

      <Label n="01">Daily playtime</Label>
      <div className="flex gap-2">
        {h.days.map((d, idx) => {
          const date = new Date(d.date + 'T12:00:00')
          const filled = d.minutes ? Math.max(1, Math.round((d.minutes / max) * rows)) : 0
          const isToday = idx === h.days.length - 1
          const weekend = date.getDay() === 0 || date.getDay() === 6
          return (
            <div key={d.date} className="group flex flex-1 flex-col items-center gap-2" title={`${date.toLocaleDateString()}: ${fmtMin(d.minutes)}`}>
              <div className="text-[11px] text-mute opacity-0 tnum transition group-hover:opacity-100">{fmtMin(d.minutes)}</div>
              <div className="flex w-full flex-col-reverse gap-[3px]">
                {Array.from({ length: rows }, (_, i) => (
                  <div key={i} className={clsx('h-3 w-full', i < filled ? (isToday ? 'bg-volt' : 'bg-plasma/80 group-hover:bg-plasma') : 'bg-edge/50')} />
                ))}
              </div>
              <div className={clsx('label', isToday ? 'text-volt' : weekend ? 'text-mute' : 'text-faint')}>
                {date.toLocaleDateString(undefined, { weekday: 'narrow' })}
              </div>
              <div className="-mt-1.5 text-[11px] text-faint tnum">{date.getDate()}</div>
            </div>
          )
        })}
      </div>

      <div className="mt-10 grid grid-cols-2 gap-10">
        <section>
          <Label n="02">Most played · 30 days</Label>
          {h.topGames.length === 0 && <div className="text-sm text-mute">Nothing tracked yet.</div>}
          <div className="space-y-3">
            {h.topGames.map((g, i) => (
              <div key={g.appId} className="flex items-center gap-3">
                <span className="w-5 font-display text-lg font-bold text-faint">{i + 1}</span>
                <GameArt appId={g.appId} className="cut-xs h-10 w-[86px] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{g.name}</span>
                    <span className="shrink-0 font-display font-semibold tnum">{fmtMin(g.minutes)}</span>
                  </div>
                  <div className="mt-1.5 h-1 bg-edge/60">
                    <div className="h-full bg-plasma" style={{ width: `${(g.minutes / topMax) * 100}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section>
          <Label n="03">Session log</Label>
          {h.sessions.length === 0 && <div className="text-sm text-mute">Sessions show up here once you play something.</div>}
          <div className="max-h-80 overflow-y-auto pr-2">
            {h.sessions.map((s) => {
              const start = new Date(s.start)
              return (
                <div key={s.id} className="flex items-baseline gap-3 border-b border-edge/50 py-2 text-sm last:border-0">
                  <span className="w-24 shrink-0 font-display text-xs text-faint tnum">
                    {start.toLocaleDateString(undefined, { month: 'short', day: '2-digit' })} {start.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{s.name}{s.simulated && <span className="text-faint"> · sim</span>}</span>
                  <span className="shrink-0 font-display font-semibold tnum">{fmtMin(((s.end ?? Date.now()) - s.start) / 60000)}</span>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <span>
      <span className="text-faint">{k} </span>
      <span className="font-display font-semibold text-ink">{v}</span>
    </span>
  )
}
