import clsx from 'clsx'
import { Check, ChevronRight, Download, Play as PlayIcon, Sparkles, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isLikelyGame } from '@shared/modes'
import type { AppState, DayTotal, GameMeta, OwnedGame } from '@shared/types'
import { api, Button, fmtClock, fmtMin, GameArt, Label, Notice, planLabel, SegmentBar, Tokens, useNow } from '../components/ui'

type Game = OwnedGame & { meta: GameMeta | null }

function greeting(): string {
  const h = new Date().getHours()
  return h < 5 ? 'Late session' : h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening'
}

export default function Home({ state, goPlay, goSettings }: { state: AppState; goPlay: (m?: number) => void; goSettings: () => void }) {
  const now = useNow(1000)
  const u = state.usage
  const lim = state.settings.limits
  const rem = u.remainingMinutes
  const [lastGame, setLastGame] = useState<Game | null>(null)
  const [week, setWeek] = useState<DayTotal[]>([])

  useEffect(() => {
    void api.getLibrary().then((all) => {
      const g = all.filter((x) => isLikelyGame(x, x.meta) && !state.settings.hiddenGames.includes(x.appId))
      setLastGame(g.find((x) => x.lastPlayed > 0) ?? g[0] ?? null)
    })
  }, [state.library.count])
  useEffect(() => {
    void api.getHistory().then((h) => setWeek(h.days.slice(-7)))
  }, [Math.floor(u.todayMinutes)])

  const tone = rem === null ? 'volt' : rem <= 0 ? 'hot' : rem <= lim.warnMinutes ? 'warn' : 'volt'
  const toneText = tone === 'hot' ? 'text-hot' : tone === 'warn' ? 'text-warn' : 'text-volt'
  const limit = u.todayLimit ?? u.weekLimit
  const segs = limit ? Math.min(24, Math.max(6, Math.round(limit / 15))) : 20
  const sessionMin = state.running ? (now - state.running.since) / 60000 : 0
  const secs = state.running ? Math.floor(((now - state.running.since) / 1000) % 60) : 0
  const heroId = state.running?.appId ?? lastGame?.appId

  return (
    <div className="space-y-8">
      <Notices state={state} goSettings={goSettings} />

      {/* Hero: the game you're in, or the one you were last in */}
      <section className="cut relative min-h-[300px] overflow-hidden bg-panel">
        {heroId && <GameArt appId={heroId} kind="hero" className="absolute inset-0" />}
        <div className="absolute inset-0 bg-gradient-to-r from-void via-void/85 to-void/20" />
        <div className="scanlines absolute inset-0 opacity-40" />
        <div className="relative grid min-h-[300px] grid-cols-[1fr_auto] gap-10 p-9">
          <div className="flex flex-col">
            {state.running ? (
              <>
                <div className="label flex items-center gap-2 text-volt">
                  <span className="h-2 w-2 animate-blink bg-volt" />Now playing{state.running.simulated && ' · simulated'}
                </div>
                <h2 className="mt-3 max-w-xl font-display text-5xl font-bold uppercase leading-[0.95]">{state.running.name}</h2>
                <div className="mt-auto pt-8">
                  <div className="label text-faint">This session</div>
                  <div className="font-display text-4xl font-semibold tnum">
                    {fmtClock(sessionMin)}<span className="text-2xl text-faint">:{String(secs).padStart(2, '0')}</span>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="label text-plasma">{greeting()}{state.settings.personaName ? `, ${state.settings.personaName}` : ''}</div>
                {lastGame ? (
                  <>
                    <div className="label mt-5 text-faint">Pick up where you left off</div>
                    <h2 className="mt-2 max-w-xl font-display text-5xl font-bold uppercase leading-[0.95]">{lastGame.name}</h2>
                    <div className="mt-2 text-sm text-mute">{fmtMin(lastGame.playtimeForever)} played{lastGame.lastPlayed ? ` · last ${new Date(lastGame.lastPlayed * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}</div>
                    <div className="mt-auto flex gap-3 pt-8">
                      <Button size="lg" onClick={() => api.launchGame(lastGame.appId, false)} disabled={rem !== null && rem <= 0}>
                        <PlayIcon className="h-4 w-4 fill-current" />Continue
                      </Button>
                      <Button size="lg" variant="secondary" onClick={() => goPlay(rem !== null && rem > 5 ? Math.floor(rem) : undefined)}>
                        <Sparkles className="h-4 w-4" />Something else
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="mt-5 font-display text-5xl font-bold uppercase leading-[0.95]">Ready when<br />you are</h2>
                    <div className="mt-auto pt-8"><Button size="lg" onClick={() => goPlay()}>Find a game</Button></div>
                  </>
                )}
              </>
            )}
          </div>

          {/* Time left: the energy bar */}
          <div className="cut-sm flex w-[310px] flex-col justify-end self-end bg-void/80 p-5 backdrop-blur-sm">
            <div className="label text-faint">{rem === null ? 'No limit tonight' : rem > 0 ? 'Time left tonight' : 'Limit reached'}</div>
            <div className={clsx('font-display text-[72px] font-bold leading-none tnum', toneText)}>
              {rem === null ? '∞' : fmtClock(Math.max(0, rem))}
            </div>
            {limit !== null && <SegmentBar className="mt-4" value={rem === null ? 1 : Math.max(0, rem) / limit} segments={segs} tone={tone} height="h-4" />}
            <div className="mt-2 flex justify-between text-xs text-mute">
              <span>{fmtMin(u.todayMinutes)} played</span>
              {u.todayLimit !== null && <span>of {fmtMin(u.todayLimit)}</span>}
            </div>
          </div>
        </div>
      </section>

      <UpNext state={state} canPlay={rem === null || rem > 0} />

      <div className="grid grid-cols-[1.3fr_1fr] gap-10">
        <section>
          <Label n="02" right={<span className="text-xs text-mute">{fmtMin(u.weekMinutes)}{u.weekLimit ? ` / ${fmtMin(u.weekLimit)}` : ''}</span>}>This week</Label>
          <WeekStrip days={week} dailyLimit={u.todayLimit} />
          {u.weekLimit !== null && (
            <div className="mt-5">
              <SegmentBar value={u.weekMinutes / u.weekLimit} segments={28} tone={u.weekMinutes >= u.weekLimit ? 'hot' : 'plasma'} height="h-2" />
              <div className="mt-1.5 text-xs text-mute">{fmtMin(Math.max(0, u.weekLimit - u.weekMinutes))} left in your weekly budget</div>
            </div>
          )}
        </section>

        <section>
          <Label n="03">Tonight's rules</Label>
          <dl className="divide-y divide-edge/60 text-sm">
            <Row k="Rule set" v={u.isWeekendRules ? 'Weekend night' : 'School night'} />
            <Row k="Daily limit" v={u.todayLimit === null ? 'None' : fmtMin(u.todayLimit)} />
            <Row k="Heads-up" v={`${lim.warnMinutes} min before`} />
            <Row k="Extensions" v={<span className="flex items-center gap-2"><Tokens total={lim.extensionsPerDay} left={u.extensionsLeftToday} /><span className="text-mute">{u.extensionsLeftToday} left</span></span>} />
            <Row k="Auto-close" v={lim.forceClose ? `On · ${lim.graceMinutes} min to save` : 'Off'} />
          </dl>
          <button onClick={goSettings} className="label mt-3 flex items-center gap-1 text-faint hover:text-volt">Adjust <ChevronRight className="h-3 w-3" /></button>
        </section>
      </div>
    </div>
  )
}

/** Games planned for later sessions, with install status and reminders. */
function UpNext({ state, canPlay }: { state: AppState; canPlay: boolean }) {
  const list = state.plans
  const missing = list.filter((p) => p.installed === false).length
  return (
    <section>
      <Label n="01" right={missing > 0 && <span className="text-xs text-warn">{missing} still to install</span>}>Up next</Label>
      {list.length === 0 ? (
        <div className="cut-sm stripes flex items-center justify-between gap-6 bg-panel/60 px-5 py-4 text-sm text-mute">
          <span>Plan games for upcoming sessions from <b className="text-ink">What to play</b> or the <b className="text-ink">Library</b>. If one isn't installed yet, Checkpoint reminds you to download it in time.</span>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {list.slice(0, 6).map((p) => {
            const date = p.date ? new Date(p.date + 'T12:00:00') : null
            return (
              <div key={p.appId} className="cut group relative flex overflow-hidden bg-panel">
                <GameArt appId={p.appId} className={clsx('w-[38%] shrink-0', p.installed === false && 'saturate-[.35]')} />
                <div className="flex min-w-0 flex-1 flex-col p-3.5">
                  <div className="label text-plasma">
                    {planLabel(p.when)}{date && p.when !== 'today' ? ` · ${date.toLocaleDateString(undefined, { weekday: 'short' })}` : ''}
                  </div>
                  <div className="mt-1 truncate font-display text-base font-bold uppercase leading-tight">{p.name}</div>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                    {p.installed === false ? (
                      <>
                        <span className="label text-warn">Not installed</span>
                        <Button size="sm" variant="plasma" onClick={() => api.installGame(p.appId)}><Download className="h-3.5 w-3.5" />Install</Button>
                      </>
                    ) : (
                      <>
                        <span className="label flex items-center gap-1 text-volt">{p.installed && <><Check className="h-3 w-3" strokeWidth={3} />Ready</>}</span>
                        <Button size="sm" variant="secondary" disabled={!canPlay} onClick={() => api.launchGame(p.appId, false)}><PlayIcon className="h-3 w-3 fill-current" />Play</Button>
                      </>
                    )}
                  </div>
                </div>
                <button onClick={() => api.removePlan(p.appId)} title="Remove from Up next" className="cut-xs absolute right-1.5 top-1.5 bg-void/80 p-1 text-faint opacity-0 transition hover:text-ink group-hover:opacity-100">
                  <X className="h-3 w-3" />
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <dt className="text-mute">{k}</dt>
      <dd className="font-display font-semibold uppercase tracking-wide">{v}</dd>
    </div>
  )
}

/** Mon–Sun columns of 15-minute blocks. */
function WeekStrip({ days, dailyLimit }: { days: DayTotal[]; dailyLimit: number | null }) {
  const today = new Date()
  const dow = (today.getDay() + 6) % 7 // Mon = 0
  const max = Math.max(dailyLimit ?? 0, 120, ...days.map((d) => d.minutes))
  const rows = Math.min(12, Math.ceil(max / 15))
  // Map the last 7 days onto Mon..Sun of the current week.
  const byDate = new Map(days.map((d) => [d.date, d.minutes]))
  const cols = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today)
    d.setDate(today.getDate() - dow + i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return { label: d.toLocaleDateString(undefined, { weekday: 'short' }), minutes: i <= dow ? byDate.get(key) ?? 0 : null, isToday: i === dow }
  })
  return (
    <div className="flex gap-3">
      {cols.map((c) => {
        const filled = c.minutes === null ? 0 : Math.ceil(c.minutes / (max / rows))
        return (
          <div key={c.label} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex w-full flex-col-reverse gap-[3px]">
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} className={clsx('h-2.5 w-full', i < filled ? (c.isToday ? 'bg-volt' : 'bg-plasma/80') : c.minutes === null ? 'bg-edge/30' : 'bg-edge/70')} />
              ))}
            </div>
            <div className={clsx('label', c.isToday ? 'text-volt' : 'text-faint')}>{c.label}</div>
            <div className="text-[11px] text-mute tnum">{c.minutes === null ? '·' : fmtMin(c.minutes)}</div>
          </div>
        )
      })}
    </div>
  )
}

function Notices({ state, goSettings }: { state: AppState; goSettings: () => void }) {
  const out = []
  if (!state.steamDetected && !state.running) {
    out.push(
      state.isWindows ? (
        <Notice key="steam" tone="info" title="Steam isn't running">Checkpoint starts tracking automatically when you launch a game through Steam.</Notice>
      ) : (
        <Notice key="steam" tone="info" title="Steam game detection is Windows-only" action={state.demoTools ? <Button size="sm" variant="secondary" onClick={goSettings}>Try a demo session</Button> : undefined}>
          Games you add yourself in the Library are still tracked here{state.demoTools ? ', and you can simulate a session in Settings to see limits and the alarm' : ''}.
        </Notice>
      )
    )
  }
  if (state.library.private) {
    out.push(
      <Notice key="priv" tone="warn" title="Your Steam game details are private" action={<Button size="sm" variant="secondary" onClick={() => api.syncLibrary()}>Check again</Button>}>
        Suggestions need your library. In Steam privacy settings, set <b className="text-ink">Game details</b> to Public.{' '}
        <button className="text-volt hover:underline" onClick={() => api.openExternal('https://steamcommunity.com/my/edit/settings')}>Open privacy settings</button>
      </Notice>
    )
  }
  if (state.library.error) {
    out.push(
      <Notice key="err" tone="warn" title="Couldn't refresh your library" action={<Button size="sm" variant="secondary" onClick={() => api.syncLibrary()}>Retry</Button>}>
        {state.library.error} Tracking and limits keep working offline.
      </Notice>
    )
  }
  if (!state.hasKey) {
    out.push(<Notice key="key" tone="warn" title="No API key saved" action={<Button size="sm" variant="secondary" onClick={goSettings}>Add key</Button>}>Library and suggestions are paused until you add a key. Tracking still works.</Notice>)
  }
  return out.length ? <div className="space-y-2">{out}</div> : null
}
