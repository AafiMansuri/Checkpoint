import clsx from 'clsx'
import { BarChart3, Gamepad2, Home as HomeIcon, Library as LibraryIcon, Settings as SettingsIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppState } from '@shared/types'
import { api, fmtMin } from './components/ui'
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

export default function App() {
  const state = useAppState()
  const [tab, setTab] = useState<Tab>('home')
  const [playMinutes, setPlayMinutes] = useState<number | null>(null)
  const isAlarm = window.location.hash.startsWith('#/alarm')

  if (!state) return <div className="flex h-full items-center justify-center text-dim">Loading…</div>
  if (isAlarm) return <Alarm state={state} />
  if (!state.settings.onboarded) return <Onboarding state={state} />

  const nav: { id: Tab; label: string; icon: typeof HomeIcon }[] = [
    { id: 'home', label: 'Home', icon: HomeIcon },
    { id: 'play', label: 'What to play', icon: Gamepad2 },
    { id: 'library', label: 'Library', icon: LibraryIcon },
    { id: 'history', label: 'History', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: SettingsIcon }
  ]
  const rem = state.usage.remainingMinutes
  const goPlay = (m?: number) => {
    setPlayMinutes(m ?? null)
    setTab('play')
  }

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-panel/60 p-4">
        <div className="mb-8 flex items-center gap-3 px-2 pt-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </div>
          <div>
            <div className="font-bold leading-tight">Checkpoint</div>
            <div className="text-xs text-dim">Play well</div>
          </div>
        </div>
        <nav className="flex flex-col gap-1">
          {nav.map((n) => (
            <button
              key={n.id}
              onClick={() => (n.id === 'play' ? goPlay() : setTab(n.id))}
              className={clsx(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition',
                tab === n.id ? 'bg-accent/10 text-accent' : 'text-dim hover:bg-panel2 hover:text-ink'
              )}
            >
              <n.icon className="h-4 w-4" />
              {n.label}
            </button>
          ))}
        </nav>
        <div className="mt-auto rounded-xl border border-line bg-bg/60 p-3 text-xs">
          {state.running ? (
            <div className="flex items-center gap-2 text-good">
              <span className="h-2 w-2 animate-pulse rounded-full bg-good" />
              <span className="truncate">Playing {state.running.name}</span>
            </div>
          ) : (
            <div className="text-dim">Not playing right now</div>
          )}
          <div className="mt-1 text-dim">{rem === null ? 'No limit today' : rem > 0 ? `${fmtMin(rem)} left today` : 'Limit reached'}</div>
        </div>
        {state.settings.personaName && (
          <div className="mt-3 flex items-center gap-2 px-2">
            {state.settings.avatarUrl && <img src={state.settings.avatarUrl} className="h-6 w-6 rounded-full" alt="" />}
            <span className="truncate text-xs text-dim">{state.settings.personaName}</span>
          </div>
        )}
      </aside>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl p-8">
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
