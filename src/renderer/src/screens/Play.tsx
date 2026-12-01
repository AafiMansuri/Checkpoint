import clsx from 'clsx'
import { Download, EyeOff, Play as PlayIcon, RefreshCw, Shuffle, Swords, User, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AppState, Plan, PlayMode, Suggestion } from '@shared/types'
import { api, Button, fmtMin, GameArt, Label, Notice, PageTitle, PlanButton, Tag } from '../components/ui'

const PRESETS = [20, 45, 90, 180]

const MODES: { id: PlayMode; label: string; hint: string; icon: typeof User; empty: string }[] = [
  { id: 'any', label: 'Anything', hint: 'Surprise me', icon: Shuffle, empty: 'Try a different amount of time.' },
  { id: 'solo', label: 'Just me', hint: 'Single-player', icon: User, empty: 'No single-player games found yet. Play-mode info may still be loading for your library.' },
  { id: 'friends', label: 'With friends', hint: 'Co-op & multiplayer', icon: Users, empty: 'No co-op or multiplayer games found yet. Play-mode info may still be loading for your library.' },
  { id: 'competitive', label: 'Competitive', hint: 'PvP matches', icon: Swords, empty: 'No competitive (PvP) games found yet. Play-mode info may still be loading for your library.' }
]

function savedMode(): PlayMode {
  try {
    const m = localStorage.getItem('playMode') as PlayMode | null
    return m && MODES.some((x) => x.id === m) ? m : 'any'
  } catch {
    return 'any'
  }
}

export default function Play({ state, initialMinutes }: { state: AppState; initialMinutes: number | null }) {
  const rem = state.usage.remainingMinutes
  const [minutes, setMinutes] = useState<number>(initialMinutes ?? (rem !== null && rem > 5 && rem < 45 ? Math.floor(rem) : 45))
  const [list, setList] = useState<Suggestion[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [launched, setLaunched] = useState<number | null>(null)
  const [mode, setModeState] = useState<PlayMode>(savedMode)
  const [hiddenNow, setHiddenNow] = useState<{ appId: number; name: string } | null>(null)
  const enriching = state.library.enrichTotal > 0 && state.library.enrichDone < state.library.enrichTotal

  const setMode = (m: PlayMode) => {
    setModeState(m)
    try {
      localStorage.setItem('playMode', m)
    } catch {
      /* per-viewer convenience only */
    }
  }
  useEffect(() => {
    let live = true
    setLoading(true)
    void api.suggest(minutes, mode).then((l) => {
      if (live) {
        setList(l)
        setLoading(false)
      }
    })
    return () => {
      live = false
    }
  }, [minutes, mode, state.library.count, state.settings.hiddenGames.length])

  const launch = (s: Suggestion) => {
    // Not installed: open Steam's install dialog instead of launching.
    if (s.installed === false) void api.installGame(s.appId)
    else void api.launchGame(s.appId, true)
    setLaunched(s.appId)
  }
  const hide = async (s: Suggestion) => {
    await api.setHidden(s.appId, true)
    setHiddenNow({ appId: s.appId, name: s.name })
  }
  const leftChip = rem !== null && rem > 5 && !PRESETS.includes(Math.floor(rem)) ? Math.floor(rem) : null
  const [top, ...rest] = list ?? []

  return (
    <div>
      <PageTitle kicker="Matchmaking for your evening" title="What to play" sub="Picks from your own library that fit the time you've got." />

      <div className="grid grid-cols-[1.15fr_1fr] gap-10">
        <section>
          <Label n="01">Time you've got</Label>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Chip key={p} active={minutes === p} onClick={() => setMinutes(p)}>{p === 180 ? '3h+' : fmtMin(p)}</Chip>
            ))}
            {leftChip !== null && <Chip active={minutes === leftChip} onClick={() => setMinutes(leftChip)} accent>What's left · {fmtMin(leftChip)}</Chip>}
          </div>
          <div className="mt-5 flex items-center gap-4">
            <input type="range" min={10} max={240} step={5} value={Math.min(240, minutes)} onChange={(e) => setMinutes(Number(e.target.value))} className="flex-1" />
            <div className="w-24 text-right font-display text-2xl font-bold tnum">{fmtMin(minutes)}</div>
          </div>
          {rem !== null && minutes > rem && (
            <div className="mt-3 text-sm text-warn">
              {rem > 0 ? `That's more than the ${fmtMin(rem)} you have left tonight.` : "You've hit today's limit, so these are picks for next time."}
            </div>
          )}
        </section>
        <section>
          <Label n="02">Who's playing?</Label>
          <div className="grid grid-cols-2 gap-2">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={clsx(
                  'cut-sm flex items-center gap-3 px-3.5 py-3 text-left transition',
                  mode === m.id ? 'bg-volt text-void' : 'bg-panel text-ink hover:bg-raise'
                )}
              >
                <m.icon className={clsx('h-5 w-5 shrink-0', mode === m.id ? 'text-void' : 'text-plasma')} />
                <div>
                  <div className="font-display text-sm font-bold uppercase tracking-wide">{m.label}</div>
                  <div className={clsx('text-xs', mode === m.id ? 'text-void/70' : 'text-mute')}>{m.hint}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-10">
        {state.library.count === 0 ? (
          <Notice tone="info" title="No library yet">
            {state.library.private ? 'Your Steam game details are private. Make them public to get suggestions.' : 'Sync your library from Settings to get suggestions.'}
          </Notice>
        ) : (
          <>
            <Label
              n="03"
              right={enriching && (
                <span className="flex items-center gap-1.5 text-xs text-mute">
                  <RefreshCw className="h-3 w-3 animate-spin" />Scanning library {state.library.enrichDone}/{state.library.enrichTotal}
                </span>
              )}
            >
              Your picks
            </Label>
            {hiddenNow && (
              <div className="cut-sm mb-4 flex items-center justify-between bg-raise px-4 py-2 text-sm">
                <span className="text-mute"><b className="text-ink">{hiddenNow.name}</b> won't be suggested again. Bring it back from the Library.</span>
                <Button size="sm" variant="ghost" onClick={async () => { await api.setHidden(hiddenNow.appId, false); setHiddenNow(null) }}>Undo</Button>
              </div>
            )}
            {list && list.length === 0 && <Notice tone="info" title="Nothing fits yet">{MODES.find((m) => m.id === mode)!.empty}</Notice>}
            <div className={clsx('transition-opacity', loading && 'opacity-50')}>
              {top && <TopPick s={top} plans={state.plans} launched={launched === top.appId} onPlay={() => launch(top)} onHide={() => hide(top)} />}
              {rest.length > 0 && (
                <div className="mt-5 grid grid-cols-4 gap-4">
                  {rest.map((s) => (
                    <Capsule key={s.appId} s={s} plans={state.plans} launched={launched === s.appId} onPlay={() => launch(s)} onHide={() => hide(s)} />
                  ))}
                </div>
              )}
            </div>
            {list && list.length > 0 && (
              <p className="mt-6 max-w-3xl text-xs leading-relaxed text-faint">
                Session lengths are estimated from each game's Steam tags: roguelikes suit short windows, open-world and story games suit long ones. Play modes come from the Steam store. Online matches get extra time for queueing and rank lower in short windows, because you can't pause them.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Chip({ active, onClick, children, accent }: { active: boolean; onClick: () => void; children: React.ReactNode; accent?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'cut-sm px-4 py-2 font-display text-sm font-bold uppercase tracking-wide transition',
        active ? 'bg-volt text-void' : accent ? 'bg-plasma/15 text-[#c3b9ff] hover:bg-plasma/25' : 'bg-panel text-mute hover:bg-raise hover:text-ink'
      )}
    >
      {children}
    </button>
  )
}

function Tags({ s }: { s: Suggestion }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {s.installed === false && <Tag tone="hot">Not installed</Tag>}
      <Tag tone="plasma">{s.style}</Tag>
      {s.shared && <Tag tone="warn">Family</Tag>}
      {s.modes.map((m) => <Tag key={m} tone="volt">{m}</Tag>)}
    </div>
  )
}

function ActionLabel({ s, launched }: { s: Suggestion; launched: boolean }) {
  if (s.installed === false) return <><Download className="h-4 w-4" />{launched ? 'Opening Steam…' : 'Install'}</>
  return <><PlayIcon className="h-4 w-4 fill-current" />{launched ? 'Launching…' : 'Play now'}</>
}

type CardProps = { s: Suggestion; plans: Plan[]; launched: boolean; onPlay: () => void; onHide: () => void }

function TopPick({ s, plans, launched, onPlay, onHide }: CardProps) {
  return (
    <div className="cut relative overflow-hidden bg-panel">
      <GameArt appId={s.appId} kind="hero" className="absolute inset-0" />
      <div className="absolute inset-0 bg-gradient-to-r from-void via-void/90 to-void/10" />
      <div className="relative flex min-h-[240px] gap-8 p-8">
        <div className="flex max-w-xl flex-1 flex-col">
          <div className="label flex items-center gap-2 text-volt"><span className="h-1.5 w-6 bg-volt" />Top pick · ~{s.fitMinutes[0]}–{s.fitMinutes[1]} min</div>
          <h3 className="mt-3 font-display text-4xl font-bold uppercase leading-[0.95]">{s.name}</h3>
          <div className="mt-3"><Tags s={s} /></div>
          <ul className="mt-4 space-y-1 text-[15px] text-mute">
            {s.reasons.map((r) => (
              <li key={r} className="flex gap-2"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rotate-45 bg-plasma" />{r}</li>
            ))}
          </ul>
        </div>
        <div className="ml-auto flex flex-col items-end justify-end gap-2">
          <Button size="lg" variant={s.installed === false ? 'plasma' : 'primary'} onClick={onPlay}><ActionLabel s={s} launched={launched} /></Button>
          <div className="flex gap-1">
            <PlanButton appId={s.appId} plans={plans} />
            <Button size="sm" variant="ghost" onClick={onHide} title="Don't suggest this game again"><EyeOff className="h-3.5 w-3.5" />Not for me</Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Capsule({ s, plans, launched, onPlay, onHide }: CardProps) {
  return (
    <div className="group flex flex-col">
      <div className="cut relative aspect-[2/3] overflow-hidden bg-panel transition group-hover:-translate-y-1">
        <GameArt appId={s.appId} kind="capsule" className={s.installed === false ? 'absolute inset-0 saturate-[.35]' : 'absolute inset-0'} />
        <div className="absolute inset-0 bg-gradient-to-t from-void via-void/30 to-transparent opacity-90" />
        <div className="absolute inset-x-0 bottom-0 p-3">
          <div className="label mb-1 text-volt">~{s.fitMinutes[0]}–{s.fitMinutes[1]} min</div>
          <div className="font-display text-lg font-bold uppercase leading-tight">{s.name}</div>
        </div>
        <button onClick={onPlay} className="absolute inset-0 flex items-center justify-center opacity-0 transition group-hover:opacity-100" title="Play">
          <span className={`cut-sm flex items-center gap-2 px-4 py-2 font-display text-xs font-bold uppercase tracking-wider text-void ${s.installed === false ? 'bg-plasma' : 'bg-volt'}`}>
            <ActionLabel s={s} launched={launched} />
          </span>
        </button>
        <button onClick={onHide} title="Not for me" className="cut-xs absolute right-2 top-2 bg-void/80 p-1.5 text-mute opacity-0 transition hover:text-ink group-hover:opacity-100">
          <EyeOff className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-2.5"><Tags s={s} /></div>
      <p className="mt-1.5 line-clamp-3 text-[13px] leading-snug text-mute" title={s.reasons.join('\n')}>{s.reasons[0]}</p>
      <div className="mt-2"><PlanButton appId={s.appId} plans={plans} align="left" /></div>
    </div>
  )
}
