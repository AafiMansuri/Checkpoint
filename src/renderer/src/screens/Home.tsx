import { Gamepad2, Sparkles } from 'lucide-react'
import type { AppState } from '@shared/types'
import { api, Button, Card, fmtMin, GameImage, Notice, Ring, useNow } from '../components/ui'

function greeting(): string {
  const h = new Date().getHours()
  return h < 5 ? 'Late one tonight' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function Home({ state, goPlay, goSettings }: { state: AppState; goPlay: (m?: number) => void; goSettings: () => void }) {
  const now = useNow(1000)
  const u = state.usage
  const rem = u.remainingMinutes
  const weekFrac = u.weekLimit ? u.weekMinutes / u.weekLimit : 0
  const tone = rem === null ? 'accent' : rem <= 0 ? 'danger' : rem <= state.settings.limits.warnMinutes ? 'warn' : 'accent'
  const sessionMin = state.running ? (now - state.running.since) / 60000 : 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{greeting()}{state.settings.personaName ? `, ${state.settings.personaName}` : ''}</h1>
        <p className="text-dim">
          {u.isWeekendRules ? 'Weekend rules tonight.' : 'School-night rules tonight.'}{' '}
          {u.extensionsLeftToday > 0 ? `${u.extensionsLeftToday} extension${u.extensionsLeftToday === 1 ? '' : 's'} available if you need one.` : 'No extensions left today.'}
        </p>
      </div>

      <StatusNotices state={state} goSettings={goSettings} />

      <div className="grid grid-cols-5 gap-6">
        <Card className="col-span-3 flex items-center gap-8 p-7">
          <Ring value={rem === null ? 1 : rem / Math.max(1, u.todayLimit ?? u.weekLimit ?? 1)} tone={tone} size={200}>
            <div className="text-4xl font-bold tabular-nums">{rem === null ? '∞' : fmtMin(Math.max(0, rem))}</div>
            <div className="mt-1 text-sm text-dim">{rem === null ? 'no limit set' : rem > 0 ? 'left today' : 'limit reached'}</div>
          </Ring>
          <div className="flex-1 space-y-5">
            <Meter label="Today" used={u.todayMinutes} limit={u.todayLimit} />
            <Meter label="This week" used={u.weekMinutes} limit={u.weekLimit} frac={weekFrac} />
            {u.extensionsUsedToday > 0 && (
              <div className="text-xs text-dim">Includes {u.extensionsUsedToday} extension{u.extensionsUsedToday === 1 ? '' : 's'} (+{u.extensionsUsedToday * 15}m) today.</div>
            )}
          </div>
        </Card>

        <Card className="col-span-2 flex flex-col overflow-hidden p-0">
          {state.running ? (
            <>
              <GameImage appId={state.running.appId} className="h-28 w-full" />
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-good">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-good" />Now playing{state.running.simulated && ' (simulated)'}
                </div>
                <div className="mt-1 truncate text-lg font-semibold">{state.running.name}</div>
                <div className="mt-auto pt-3 text-sm text-dim">This session: <span className="font-semibold tabular-nums text-ink">{fmtMin(sessionMin)}</span></div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col p-6">
              <Sparkles className="h-6 w-6 text-accent" />
              <div className="mt-3 text-lg font-semibold">Got some time?</div>
              <p className="mt-1 text-sm text-dim">Tell Checkpoint how long you have and get a few picks from your library that fit.</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                {rem !== null && rem > 5 && <Button onClick={() => goPlay(Math.floor(rem))}><Gamepad2 className="h-4 w-4" />Use my {fmtMin(rem)}</Button>}
                <Button variant={rem !== null && rem > 5 ? 'secondary' : 'primary'} onClick={() => goPlay()}>Find a game</Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}

function Meter({ label, used, limit, frac }: { label: string; used: number; limit: number | null; frac?: number }) {
  const f = frac ?? (limit ? used / limit : 0)
  const color = f >= 1 ? 'bg-danger' : f >= 0.85 ? 'bg-warn' : 'bg-accent'
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-dim">
          <span className="font-semibold text-ink">{fmtMin(used)}</span>{limit ? ` of ${fmtMin(limit)}` : ' played'}
        </span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line">
        <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${Math.min(100, f * 100)}%` }} />
      </div>
    </div>
  )
}

function StatusNotices({ state, goSettings }: { state: AppState; goSettings: () => void }) {
  const out = []
  if (!state.steamDetected && !state.running) {
    out.push(
      state.isWindows ? (
        <Notice key="steam" tone="info" title="Steam isn't running">Checkpoint starts tracking automatically when you launch a game through Steam.</Notice>
      ) : (
        <Notice key="steam" tone="info" title="Live game detection works on Windows" action={state.demoTools ? <Button variant="secondary" onClick={goSettings}>Try a demo session</Button> : undefined}>
          On this OS you can still browse suggestions{state.demoTools ? ', or simulate a session in Settings to see limits and the alarm in action' : ''}.
        </Notice>
      )
    )
  }
  if (state.library.private) {
    out.push(
      <Notice key="priv" tone="warn" title="Your Steam game details are private" action={<Button variant="secondary" onClick={() => api.syncLibrary()}>Check again</Button>}>
        Suggestions need your library. In Steam privacy settings, set <b className="text-ink">Game details</b> to Public.{' '}
        <button className="font-semibold text-accent hover:underline" onClick={() => api.openExternal('https://steamcommunity.com/my/edit/settings')}>Open privacy settings</button>
      </Notice>
    )
  }
  if (state.library.error) {
    out.push(
      <Notice key="err" tone="warn" title="Couldn't refresh your library" action={<Button variant="secondary" onClick={() => api.syncLibrary()}>Retry</Button>}>
        {state.library.error} Tracking and limits keep working offline.
      </Notice>
    )
  }
  if (!state.hasKey) {
    out.push(<Notice key="key" tone="warn" title="No API key saved" action={<Button variant="secondary" onClick={goSettings}>Add key</Button>}>Library and suggestions are paused until you add a key. Tracking still works.</Notice>)
  }
  return out.length ? <div className="space-y-3">{out}</div> : null
}
