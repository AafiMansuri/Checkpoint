import { describe, expect, it } from 'vitest'
import { suggest, profileFor, fitScore } from '../src/main/suggest'
import type { GameMeta, OwnedGame } from '../src/shared/types'

const game = (appId: number, name: string, extra: Partial<OwnedGame> = {}): OwnedGame => ({ appId, name, playtimeForever: 300, playtime2Weeks: 0, lastPlayed: 0, ...extra })
const meta = (appId: number, tags: string[]): GameMeta => ({ appId, tags, genres: [], fetchedAt: 0, source: 'steamspy' })

const games = [game(1, 'Hades'), game(2, 'Witcher 3'), game(3, 'Civ VI'), game(4, 'Wallpaper Engine')]
const metas = new Map([
  [1, meta(1, ['Roguelike', 'Action', 'Hack and Slash'])],
  [2, meta(2, ['Open World', 'RPG', 'Story Rich'])],
  [3, meta(3, ['Strategy', '4X', 'Turn-Based'])],
  [4, meta(4, ['Utilities'])]
])

describe('suggest', () => {
  it('roguelikes win short windows', () => {
    expect(suggest(25, games, metas, Date.now(), 'd')[0].name).toBe('Hades')
  })
  it('long games win long windows', () => {
    const top = suggest(180, games, metas, Date.now(), 'd')[0].name
    expect(['Witcher 3', 'Civ VI']).toContain(top)
  })
  it('excludes software and gives reasons', () => {
    const out = suggest(60, games, metas, Date.now(), 'd')
    expect(out.find((s) => s.name === 'Wallpaper Engine')).toBeUndefined()
    for (const s of out) expect(s.reasons.length).toBeGreaterThan(0)
  })
  it('fit is low when the window is shorter than the minimum commitment', () => {
    const p = profileFor(metas.get(3)!).profile
    expect(fitScore(20, p)).toBeLessThan(0.3)
  })
})
