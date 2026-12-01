import { describe, expect, it } from 'vitest'
import { modesFor } from '../src/shared/modes'
import { suggest } from '../src/main/suggest'
import type { GameMeta, OwnedGame } from '../src/shared/types'

const meta = (appId: number, tags: string[], categories?: string[]): GameMeta => ({ appId, tags, genres: [], categories, fetchedAt: 0, source: 'steamspy' })
const game = (appId: number, name: string, extra: Partial<OwnedGame> = {}): OwnedGame => ({ appId, name, playtimeForever: 600, playtime2Weeks: 0, lastPlayed: 0, ...extra })

describe('modesFor', () => {
  it('reads store categories', () => {
    const cs = modesFor(meta(730, ['FPS', 'Shooter'], ['Multi-player', 'Online PvP', 'Steam Trading Cards']))
    expect(cs).toMatchObject({ solo: false, pvp: true, matchmade: true, needsOthers: true })
    const ittakestwo = modesFor(meta(1, ['Co-op'], ['Multi-player', 'Online Co-op', 'Shared/Split Screen Co-op']))
    expect(ittakestwo).toMatchObject({ solo: false, coop: true, localCoop: true, matchmade: false })
    const hades = modesFor(meta(2, ['Roguelike'], ['Single-player']))
    expect(hades).toMatchObject({ solo: true, multiplayer: false })
  })
  it('falls back to tags when categories are missing', () => {
    expect(modesFor(meta(3, ['Roguelike'])).solo).toBe(true) // no multiplayer signal → assume solo
    expect(modesFor(meta(4, ['Battle Royale', 'PvP', 'Multiplayer'])).solo).toBe(false)
  })
})

describe('suggest with play modes', () => {
  const games = [
    game(730, 'Counter-Strike 2', { playtime2Weeks: 600 }), // played a lot lately
    game(1145360, 'Hades'),
    game(1426210, 'It Takes Two'),
    game(1172470, 'Apex Legends'),
    game(892970, 'Valheim')
  ]
  const metas = new Map([
    [730, meta(730, ['FPS', 'Shooter', 'Competitive'], ['Multi-player', 'Online PvP'])],
    [1145360, meta(1145360, ['Action Roguelike', 'Roguelike'], ['Single-player'])],
    [1426210, meta(1426210, ['Co-op', 'Adventure', 'Platformer'], ['Multi-player', 'Online Co-op', 'Shared/Split Screen Co-op'])],
    [1172470, meta(1172470, ['Battle Royale', 'FPS'], ['Multi-player', 'Online PvP'])],
    [892970, meta(892970, ['Open World Survival Craft', 'Survival'], ['Single-player', 'Multi-player', 'Online Co-op'])]
  ])
  const run = (min: number, mode: 'any' | 'solo' | 'friends' | 'competitive') => suggest(min, games, metas, Date.now(), 'd', { mode })

  it('does not lead with online matches in a short "anything" window', () => {
    const out = run(30, 'any')
    expect(out[0].name).toBe('Hades')
    expect(out.slice(0, 2).map((s) => s.name)).not.toContain('Counter-Strike 2')
  })
  it('"just me" excludes multiplayer-only games', () => {
    const names = run(60, 'solo').map((s) => s.name)
    expect(names).not.toContain('Counter-Strike 2')
    expect(names).not.toContain('It Takes Two')
    expect(names).toContain('Hades')
  })
  it('"with friends" prefers co-op and only shows multiplayer games', () => {
    const out = run(90, 'friends')
    expect(out.map((s) => s.name)).not.toContain('Hades')
    // Co-op games rank near the top; a competitive game you play a lot can still compete.
    expect(out.slice(0, 2).some((s) => s.modes.some((m) => m.includes('o-op')))).toBe(true)
    expect(out.find((s) => s.name === 'It Takes Two')!.reasons.join(' ')).toMatch(/co-op/i)
  })
  it('"competitive" only shows PvP, with queue time included', () => {
    const out = run(60, 'competitive')
    expect(out.every((s) => s.modes.includes('PvP'))).toBe(true)
    expect(out[0].reasons.join(' ')).toMatch(/queue/i)
  })
  it('hidden games are never suggested', () => {
    const out = suggest(30, games, metas, Date.now(), 'd', { hidden: new Set([1145360]) })
    expect(out.map((s) => s.name)).not.toContain('Hades')
  })
})
