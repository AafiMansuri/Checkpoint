import { Play, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { AppState, GameMeta, OwnedGame } from '@shared/types'
import { api, Badge, Button, Card, fmtMin, GameImage, Input } from '../components/ui'

type Game = OwnedGame & { meta: GameMeta | null }

export default function Library({ state }: { state: AppState }) {
  const [games, setGames] = useState<Game[]>([])
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<'recent' | 'most' | 'name' | 'backlog'>('recent')

  useEffect(() => {
    void api.getLibrary().then(setGames)
  }, [state.library.count, state.library.lastSync, Math.floor(state.library.enrichDone / 20)])

  const shown = useMemo(() => {
    let g = games.filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase()) || x.meta?.tags.some((t) => t.toLowerCase().includes(q.toLowerCase())))
    if (sort === 'backlog') g = g.filter((x) => x.playtimeForever === 0)
    const s = [...g]
    if (sort === 'most') s.sort((a, b) => b.playtimeForever - a.playtimeForever)
    if (sort === 'name') s.sort((a, b) => a.name.localeCompare(b.name))
    return s
  }, [games, q, sort])

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold">Library</h1>
          <p className="text-dim">{state.library.count} games{state.library.lastSync ? ` · synced ${new Date(state.library.lastSync).toLocaleString()}` : ''}</p>
        </div>
        <Button variant="secondary" onClick={() => api.syncLibrary()}>Sync now</Button>
      </div>
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-dim" />
          <Input className="pl-9" placeholder="Search by name or tag (e.g. roguelike)" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="rounded-lg border border-line bg-bg px-3 text-sm">
          <option value="recent">Recently played</option>
          <option value="most">Most played</option>
          <option value="name">Name</option>
          <option value="backlog">Never played</option>
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {shown.slice(0, 300).map((g) => (
          <Card key={g.appId} className="group overflow-hidden p-0">
            <div className="relative">
              <GameImage appId={g.appId} className="h-32 w-full" />
              <button
                onClick={() => api.launchGame(g.appId, false)}
                className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition group-hover:opacity-100"
                title="Play on Steam"
              >
                <Play className="h-8 w-8 text-white" />
              </button>
            </div>
            <div className="p-3">
              <div className="truncate font-semibold">{g.name}</div>
              <div className="text-xs text-dim">
                {g.playtimeForever ? `${fmtMin(g.playtimeForever)} played` : 'Never played'}
                {g.playtime2Weeks ? ` · ${fmtMin(g.playtime2Weeks)} last 2 weeks` : ''}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {(g.meta?.tags.length ? g.meta.tags : g.meta?.genres ?? []).slice(0, 3).map((t) => <Badge key={t}>{t}</Badge>)}
                {!g.meta && <span className="text-[11px] text-dim/70">Tags loading…</span>}
              </div>
            </div>
          </Card>
        ))}
      </div>
      {shown.length > 300 && <div className="text-center text-sm text-dim">Showing 300 of {shown.length}. Search to narrow down.</div>}
    </div>
  )
}
