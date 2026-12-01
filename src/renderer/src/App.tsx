import clsx from 'clsx'
import { useEffect, useState } from 'react'
import type { AppState } from '@shared/types'
import { api, fmtMin, Logo, setCustomArt } from './components/ui'
import Alarm from './screens/Alarm'
import History from './screens/History'
import Home from './screens/Home'
import Library from './screens/Library'
import Onboarding from './screens/Onboarding'
import Play from './screens/Play'
import Settings from './screens/Settings'

export type Tab = 'home' | 'play' | 'library' | 'history' | 'settings'

function useAppState(): AppState | null {
  const [s, setS] = useState<AppState | null>(null)
  useEffect(() => {
    void api.getState().then(setS)
    return api.onState(setS)
  }, [])
  return s
}

const NAV: { id: Tab; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'play', label: 'What to play' },
  { id: 'library', label: 'Library' },
  { id: 'history', label: 'Logbook' },
  { id: 'settings', label: 'Settings' }
]

export default function App() {
  const state = useAppState()
  const [tab, setTab] = useState<Tab>('home')
  const [playMinutes, setPlayMinutes] = useState<number | null>(null)
  const isAlarm = window.location.hash.startsWith('#/alarm')

  if (!state) return <div className="flex h-full items-center justify-center label text-mute">Loading…</div>
  setCustomArt(state.customGames)
  if (isAlarm) return <Alarm state={state} />
  if (!state.settings.onboarded) return <Onboarding state={state} />

  const rem = state.usage.remainingMinutes
  const goPlay = (m?: number) => {
    setPlayMinutes(m ?? null)
    setTab('play')
  }
  const remTone = rem === null ? 'text-mute' : rem <= 0 ? 'text-hot' : rem <= state.settings.limits.warnMinutes ? 'text-warn' : 'text-volt'

  return (
    <div className="flex h-full flex-col">
      <header className="relative z-10 flex h-16 shrink-0 items-center gap-8 border-b border-edge/80 bg-void/80 px-7 backdrop-blur">
        <div className="flex items-center gap-3">
          <Logo size={30} />
          <div className="font-display text-lg font-bold uppercase tracking-[0.18em]">Checkpoint</div>
        </div>
        <nav className="flex h-full items-stretch gap-1">
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => (n.id === 'play' ? goPlay() : setTab(n.id))}
              className={clsx(
                'relative px-3.5 font-display text-[13px] font-semibold uppercase tracking-wider transition',
                tab === n.id ? 'text-ink' : 'text-faint hover:text-mute'
              )}
            >
              {n.label}
              {tab === n.id && <span className="absolute inset-x-3 bottom-0 h-[3px] bg-volt shadow-volt" />}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-5">
          {state.running && (
            <div className="flex max-w-[220px] items-center gap-2">
              <span className="h-2 w-2 animate-blink bg-volt" />
              <span className="truncate text-sm text-mute">{state.running.name}</span>
            </div>
          )}
          <div className="text-right">
            <div className="label text-faint">{rem === null ? 'No limit' : rem > 0 ? 'Left today' : 'Limit'}</div>
            <div className={clsx('font-display text-lg font-bold leading-none tnum', remTone)}>{rem === null ? '∞' : rem > 0 ? fmtMin(rem) : 'Reached'}</div>
          </div>
          {state.settings.avatarUrl && <img src={state.settings.avatarUrl} className="cut-xs h-8 w-8" alt="" title={state.settings.personaName ?? ''} />}
        </div>
      </header>
      <main className="flex-1 overflow-y-auto">
        <div key={tab} className="animate-rise mx-auto max-w-6xl px-8 py-8">
          {tab === 'home' && <Home state={state} goPlay={goPlay} goSettings={() => setTab('settings')} />}
          {tab === 'play' && <Play state={state} initialMinutes={playMinutes} />}
          {tab === 'library' && <Library state={state} />}
          {tab === 'history' && <History />}
          {tab === 'settings' && <Settings state={state} />}
        </div>
      </main>
    </div>
  )
}
