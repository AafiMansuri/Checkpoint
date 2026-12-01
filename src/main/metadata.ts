// Background enrichment of the library with tags, cached locally so suggestions are fast and work offline.
// SteamSpy asks for at most ~1 request/second, so we go slowly and do the most relevant games first.
import { fetchGameMeta, SteamError } from './steam'
import { library, metaCache } from './store'

const STALE_MS = 30 * 24 * 3600 * 1000
let running = false
let progress = { done: 0, total: 0 }
let onChange: () => void = () => {}

export function setMetaListener(fn: () => void): void {
  onChange = fn
}

export function enrichProgress(): { done: number; total: number } {
  return progress
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function enrichLibrary(): Promise<void> {
  if (running) return
  running = true
  try {
    const games = [...library.get().games].sort(
      (a, b) => b.playtime2Weeks - a.playtime2Weeks || b.lastPlayed - a.lastPlayed || b.playtimeForever - a.playtimeForever
    )
    const cache = metaCache.get().byId
    const todo = games.filter((g) => {
      const m = cache[g.appId]
      return !m || Date.now() - m.fetchedAt > STALE_MS
    })
    progress = { done: games.length - todo.length, total: games.length }
    onChange()
    for (const g of todo) {
      try {
        const meta = await fetchGameMeta(g.appId)
        metaCache.update((c) => {
          c.byId[g.appId] = meta
        })
      } catch (e) {
        if (e instanceof SteamError && e.code === 'offline') break // try again on next sync
      }
      progress = { ...progress, done: progress.done + 1 }
      onChange()
      await sleep(1100)
    }
  } finally {
    running = false
    onChange()
  }
}
