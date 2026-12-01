import clsx from 'clsx'
import { Download, Eye, EyeOff, Pencil, Play, Plus, RefreshCw, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { modeLabels, modesFor } from '@shared/modes'
import type { AppState, CustomGame, GameMeta, OwnedGame } from '@shared/types'
import AddGame from '../components/AddGame'
import { api, Button, fmtMin, GameArt, Input, PageTitle, PlanButton, Select, Tag } from '../components/ui'

type Game = OwnedGame & { meta: GameMeta | null }
type ModeFilter = 'all' | 'installed' | 'notinstalled' | 'solo' | 'coop' | 'pvp' | 'family' | 'custom' | 'hidden'
const SOURCE_TAG = { epic: 'Epic', gog: 'GOG', riot: 'Riot', manual: 'Added' } as const
const HIDE_TAGS = ['Singleplayer', 'Multiplayer', 'Co-op', 'Online Co-Op', 'PvP']

export default function Library({ state }: { state: AppState }) {
  const [games, setGames] = useState<Game[]>([])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'recent' | 'most' | 'name' | 'backlog'>('recent')
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all')
  const [syncing, setSyncing] = useState(false)
  // null = closed, 'new' = add flow, or the game being edited
  const [dialog, setDialog] = useState<'new' | CustomGame | null>(null)
  const customById = useMemo(() => new Map(state.customGames.map((g) => [g.id, g])), [state.customGames])
  const hidden = useMemo(() => new Set(state.settings.hiddenGames), [state.settings.hiddenGames])

  useEffect(() => {
    void api.getLibrary().then(setGames)
  }, [state.library.count, state.library.lastSync, Math.floor(state.library.enrichDone / 20), state.customGames])

  const shown = useMemo(() => {
    const needle = q.toLowerCase()
    let g = games.filter((x) => !q || x.name.toLowerCase().includes(needle) || x.meta?.tags.some((t) => t.toLowerCase().includes(needle)))
    if (sort === 'backlog') g = g.filter((x) => x.playtimeForever === 0)
    if (modeFilter === 'hidden') g = g.filter((x) => hidden.has(x.appId))
    else if (modeFilter === 'family') g = g.filter((x) => x.source === 'family')
    else if (modeFilter === 'custom') g = g.filter((x) => x.appId < 0)
    else if (modeFilter === 'installed') g = g.filter((x) => x.installed === true)
    else if (modeFilter === 'notinstalled') g = g.filter((x) => x.installed === false)
    else if (modeFilter !== 'all') {
      g = g.filter((x) => {
        const m = modesFor(x.meta)
        return modeFilter === 'solo' ? m.solo && m.known : modeFilter === 'coop' ? m.coop : m.pvp
      })
    }
    const s = [...g]
    if (sort === 'most') s.sort((a, b) => b.playtimeForever - a.playtimeForever)
    if (sort === 'name') s.sort((a, b) => a.name.localeCompare(b.name))
    return s
  }, [games, q, sort, modeFilter, hidden])

  const sync = async () => {
    setSyncing(true)
    await api.syncLibrary()
    setSyncing(false)
  }

  return (
    <div>
      <PageTitle
        kicker={state.library.lastSync ? `Synced ${new Date(state.library.lastSync).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : 'Not synced yet'}
        title="Library"
        sub={
          <>
            <span className="font-display font-semibold text-ink">{state.library.count + state.customGames.length}</span> games
            {state.library.sharedCount > 0 && <> · <span className="font-display font-semibold text-warn">{state.library.sharedCount}</span> via Family Sharing</>}
            {state.customGames.length > 0 && <> · <span className="font-display font-semibold text-plasma">{state.customGames.length}</span> added by you</>}
          </>
        }
        right={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={sync} busy={syncing}><RefreshCw className="h-3.5 w-3.5" />Sync Steam</Button>
            <Button onClick={() => setDialog('new')}><Plus className="h-4 w-4" />Add a game</Button>
          </div>
        }
      />
      {dialog && <AddGame editing={dialog === 'new' ? null : dialog} onClose={() => setDialog(null)} />}

      <div className="mb-6 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-faint" />
          <Input className="pl-9" placeholder="Search by name or tag, e.g. roguelike" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select value={sort} onChange={(v) => setSort(v as typeof sort)} className="w-48">
          <option value="recent">Recently played</option>
          <option value="most">Most played</option>
          <option value="name">A–Z</option>
          <option value="backlog">Never played</option>
        </Select>
        <Select value={modeFilter} onChange={(v) => setModeFilter(v as ModeFilter)} className="w-56">
          <option value="all">Show everything</option>
          {state.installKnown && <option value="installed">Installed</option>}
          {state.installKnown && <option value="notinstalled">Not installed</option>}
          <option value="solo">Single-player</option>
          <option value="coop">Co-op</option>
          <option value="pvp">Competitive (PvP)</option>
          <option value="family">Family Sharing ({state.library.sharedCount})</option>
          <option value="custom">Added by you ({state.customGames.length})</option>
          <option value="hidden">Hidden ({hidden.size})</option>
        </Select>
      </div>

      <div className="grid grid-cols-5 gap-x-4 gap-y-6">
        {shown.slice(0, 300).map((g) => {
          const isHidden = hidden.has(g.appId)
          const custom = customById.get(g.appId)
          const modes = g.meta ? modeLabels(modesFor(g.meta)) : []
          const genre = (g.meta?.tags.length ? g.meta.tags : g.meta?.genres ?? []).find((t) => !HIDE_TAGS.includes(t))
          return (
            <div key={g.appId} className={clsx('group', isHidden && 'opacity-50')}>
              <div className="cut relative aspect-[2/3] overflow-hidden bg-panel transition group-hover:-translate-y-1">
                <GameArt appId={g.appId} kind="capsule" className={g.installed === false ? 'absolute inset-0 saturate-[.35]' : 'absolute inset-0'} />
                <div className="absolute inset-0 bg-gradient-to-t from-void/95 via-transparent to-transparent" />
                <div className="absolute left-2 top-2 flex flex-col items-start gap-1 [&>span]:bg-void/90">
                  {g.installed === false && <Tag tone="hot">Not installed</Tag>}
                  {g.source === 'family' && <Tag tone="warn">Family</Tag>}
                  {custom && <Tag tone="plasma">{SOURCE_TAG[custom.source]}</Tag>}
                  {g.playtime2Weeks > 0 && <Tag tone="volt">Active</Tag>}
                  {g.playtimeForever === 0 && <Tag tone="plasma">New</Tag>}
                </div>
                <button
                  onClick={() => (g.installed === false ? api.installGame(g.appId) : api.launchGame(g.appId, false))}
                  className="absolute inset-0 flex items-center justify-center bg-void/40 opacity-0 transition group-hover:opacity-100"
                  title={g.installed === false ? 'Install with Steam' : custom ? 'Play' : 'Play on Steam'}
                >
                  {g.installed === false ? (
                    <span className="cut-sm flex items-center gap-2 bg-plasma px-3 py-2.5 font-display text-xs font-bold uppercase tracking-wider text-void"><Download className="h-4 w-4" />Install</span>
                  ) : (
                    <span className="cut-sm bg-volt p-3 text-void"><Play className="h-5 w-5 fill-current" /></span>
                  )}
                </button>
                <button
                  onClick={() => api.setHidden(g.appId, !isHidden)}
                  className={clsx('cut-xs absolute right-2 top-2 bg-void/80 p-1.5 transition hover:text-ink', isHidden ? 'text-warn' : 'text-mute opacity-0 group-hover:opacity-100')}
                  title={isHidden ? 'Show in suggestions again' : 'Hide from suggestions'}
                >
                  {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                {custom && (
                  <button
                    onClick={() => setDialog(custom)}
                    className="cut-xs absolute right-2 top-10 bg-void/80 p-1.5 text-mute opacity-0 transition hover:text-ink group-hover:opacity-100"
                    title="Edit this game"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
                <div className="absolute inset-x-0 bottom-0 p-2.5">
                  <div className="font-display text-[15px] font-bold uppercase leading-tight">{g.name}</div>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                <span className="shrink-0 whitespace-nowrap tnum text-mute">{g.playtimeForever ? fmtMin(g.playtimeForever) : 'Unplayed'}</span>
                <span className="truncate text-faint">{g.meta ? [genre, ...modes].filter(Boolean).slice(0, 2).join(' · ') : 'Scanning…'}</span>
              </div>
              <div className={clsx('mt-1.5 transition', !state.plans.some((p) => p.appId === g.appId) && 'opacity-0 group-hover:opacity-100')}>
                <PlanButton appId={g.appId} plans={state.plans} align="left" />
              </div>
            </div>
          )
        })}
      </div>
      {shown.length === 0 && <div className="py-16 text-center label text-faint">No games match</div>}
      {shown.length > 300 && <div className="mt-8 text-center text-sm text-mute">Showing 300 of {shown.length}. Search to narrow it down.</div>}
    </div>
  )
}
