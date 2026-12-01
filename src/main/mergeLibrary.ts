// Combines the three sources of games into one library (pure, so it's unit-testable):
// 1. owned games from the Web API (authoritative playtime),
// 2. Steam Families shared games from the family endpoints (if Steam allowed it),
// 3. games installed on this PC that the API didn't list (typically family-shared).
import type { OwnedGame } from '../shared/types'
import { isTool, type InstalledApp, type LocalPlaytime } from './localSteam'

export function mergeLibrary(
  owned: OwnedGame[],
  family: OwnedGame[] | null,
  installed: InstalledApp[],
  local: Map<number, LocalPlaytime>,
  steamId: string
): OwnedGame[] {
  const byId = new Map<number, OwnedGame>()
  for (const g of owned) byId.set(g.appId, { ...g, source: 'owned' })
  const result = () => {
    // When local Steam files were readable, every game gets a definite installed flag.
    if (installed.length === 0) return [...byId.values()]
    const ok = new Map(installed.map((a) => [a.appId, a.installed]))
    return [...byId.values()].map((g) => ({ ...g, installed: ok.get(g.appId) ?? false }))
  }

  const withLocalPlaytime = (g: OwnedGame): OwnedGame => {
    const lp = local.get(g.appId)
    if (!lp) return g
    return {
      ...g,
      playtimeForever: Math.max(g.playtimeForever, lp.playtime),
      playtime2Weeks: Math.max(g.playtime2Weeks, lp.playtime2Weeks),
      lastPlayed: Math.max(g.lastPlayed, lp.lastPlayed)
    }
  }

  for (const g of family ?? []) {
    if (byId.has(g.appId) || isTool(g)) continue
    byId.set(g.appId, withLocalPlaytime({ ...g, source: 'family' }))
  }

  for (const app of installed) {
    if (byId.has(app.appId) || isTool(app)) continue
    // A different license owner means it's shared with you; otherwise it's simply installed.
    const shared = app.lastOwner !== null && app.lastOwner !== steamId
    byId.set(
      app.appId,
      withLocalPlaytime({
        appId: app.appId,
        name: app.name,
        playtimeForever: 0,
        playtime2Weeks: 0,
        lastPlayed: 0,
        source: shared ? 'family' : 'installed'
      })
    )
  }
  return result()
}
