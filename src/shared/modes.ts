// Works out how a game can be played (solo, co-op, competitive…) from Steam store
// categories (most reliable) and SteamSpy community tags (fallback).
import type { GameMeta, OwnedGame } from './types'

export interface GameModes {
  solo: boolean
  coop: boolean
  localCoop: boolean
  pvp: boolean
  mmo: boolean
  multiplayer: boolean
  /** Online matches you queue for and can't pause (PvP without a single-player mode, or MMOs). */
  matchmade: boolean
  /** Co-op/multiplayer only: needs other people to play at all. */
  needsOthers: boolean
  /** False when we have no mode information at all for this game. */
  known: boolean
}

const has = (list: string[], ...names: string[]) => names.some((n) => list.includes(n))

export function modesFor(meta: GameMeta | null): GameModes {
  const cats = meta?.categories ?? []
  const tags = meta ? [...meta.tags, ...meta.genres] : []

  const coop = has(cats, 'Co-op', 'Online Co-op', 'LAN Co-op', 'Shared/Split Screen Co-op') || has(tags, 'Co-op', 'Online Co-Op', 'Local Co-Op')
  const localCoop = has(cats, 'Shared/Split Screen Co-op', 'Shared/Split Screen') || has(tags, 'Local Co-Op', 'Local Multiplayer')
  const pvp =
    has(cats, 'PvP', 'Online PvP', 'LAN PvP', 'Shared/Split Screen PvP') ||
    has(tags, 'PvP', 'Competitive', 'Battle Royale', 'MOBA', 'Hero Shooter')
  const mmo = has(cats, 'MMO') || has(tags, 'Massively Multiplayer', 'MMORPG', 'MMO')
  const multiplayer = coop || pvp || mmo || has(cats, 'Multi-player') || has(tags, 'Multiplayer')

  // With store categories we can trust "Single-player" being absent. With tags only, a game is
  // assumed playable solo unless it's tagged multiplayer and not tagged single-player.
  const solo = cats.length > 0 ? has(cats, 'Single-player') || has(tags, 'Singleplayer') : has(tags, 'Singleplayer') || !multiplayer
  const known = cats.length > 0 || has(tags, 'Singleplayer') || multiplayer

  return {
    solo,
    coop,
    localCoop,
    pvp,
    mmo,
    multiplayer,
    matchmade: (pvp && !solo) || mmo,
    needsOthers: multiplayer && !solo && !mmo,
    known
  }
}

/** Short labels for badges, most useful first. */
export function modeLabels(m: GameModes): string[] {
  if (!m.known) return [] // don't show a guessed "Solo" badge
  const out: string[] = []
  if (m.solo) out.push('Solo')
  if (m.localCoop) out.push('Local co-op')
  else if (m.coop) out.push('Co-op')
  if (m.mmo) out.push('MMO')
  else if (m.pvp) out.push('PvP')
  else if (m.multiplayer && !m.coop) out.push('Multiplayer')
  return out
}

const NOT_GAMES = new Set([
  'Utilities', 'Software', 'Video Production', 'Design & Illustration', 'Animation & Modeling',
  'Audio Production', 'Photo Editing', 'Benchmark', 'Web Publishing', 'Game Development', 'Software Training'
])
const NOT_GAME_NAME = /(dedicated server|soundtrack|\bSDK\b|\bdemo\b|test server|playtest|benchmark|wallpaper engine)/i

/** Filters out software, soundtracks, servers and similar entries that aren't games. */
export function isLikelyGame(g: Pick<OwnedGame, 'name'>, meta: GameMeta | null): boolean {
  if (NOT_GAME_NAME.test(g.name)) return false
  if (meta && [...meta.tags, ...meta.genres].some((t) => NOT_GAMES.has(t))) return false
  return true
}
