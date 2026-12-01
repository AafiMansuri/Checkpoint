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
      // Missing, stale, or cached before play-mode categories were collected.
      return !m || Date.now() - m.fetchedAt > STALE_MS || m.categories === undefined
    })
    progress = { done: games.length - todo.length, total: games.length }
    onChange()
    let backoffs = 0
    for (let i = 0; i < todo.length; i++) {
      const g = todo[i]
      try {
        const old = cache[g.appId]
        const meta = await fetchGameMeta(g.appId, old && old.categories === undefined && Date.now() - old.fetchedAt <= STALE_MS ? old : undefined)
        metaCache.update((c) => {
          c.byId[g.appId] = meta
        })
        backoffs = 0
      } catch (e) {
        if (e instanceof SteamError && e.code === 'offline') break // try again on next sync
        if (e instanceof SteamError && e.code === 'rate_limited' && backoffs < 5) {
          backoffs++
          await sleep(60_000 * backoffs) // back off, then retry the same game
          i--
          continue
        }
      }
      progress = { ...progress, done: progress.done + 1 }
      onChange()
      await sleep(1600) // stays under both SteamSpy's and the store's rate limits
    }
  } finally {
    running = false
    onChange()
  }
}
