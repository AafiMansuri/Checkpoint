// Pure helpers for games the user adds themselves (Epic, Riot, GOG, standalone…).
// They get negative IDs so every Steam-keyed feature (sessions, plans, hiding, suggestions) just works.
import type { CustomGame, CustomGameInput, GameMeta, OwnedGame, Session } from '../shared/types'
import { MIN } from './time'

/** Synthetic tags/categories, so the suggestion engine and play-mode filters treat custom games like Steam ones. */
export const STYLE_TAG = { quick: 'Quick game', medium: 'Medium game', long: 'Long game' } as const

export function metaFor(g: CustomGame): GameMeta {
  const categories: string[] = []
  if (g.modes.includes('solo')) categories.push('Single-player')
  if (g.modes.includes('coop')) categories.push('Multi-player', 'Online Co-op')
  if (g.modes.includes('pvp')) categories.push('Multi-player', 'Online PvP')
  return { appId: g.id, tags: [STYLE_TAG[g.style]], genres: [], categories: [...new Set(categories)], fetchedAt: g.addedAt, source: 'custom' }
}

/** Playtime for a custom game comes from Checkpoint's own session log. */
export function ownedFromSessions(g: CustomGame, sessions: Session[], now: number): OwnedGame {
  let total = 0, recent = 0, last = 0
  const twoWeeksAgo = now - 14 * 24 * 60 * MIN
  for (const s of sessions) {
    if (s.appId !== g.id) continue
    const end = s.end ?? now
    total += end - s.start
    if (end > twoWeeksAgo) recent += end - Math.max(s.start, twoWeeksAgo)
    last = Math.max(last, end)
  }
  return {
    appId: g.id,
    name: g.name,
    playtimeForever: Math.round(total / MIN),
    playtime2Weeks: Math.round(recent / MIN),
    lastPlayed: Math.round(last / 1000),
    source: 'owned'
  }
}

export function nextId(list: CustomGame[]): number {
  return Math.min(0, ...list.map((g) => g.id)) - 1
}

const clean = (s: unknown, max = 200) => String(s ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max)

/** Validates and normalizes form input. Throws a readable message on bad input. */
export function normalize(input: CustomGameInput, list: CustomGame[], now: number): CustomGame {
  const name = clean(input.name, 120)
  if (!name) throw new Error('Give the game a name.')
  const processNames = [...new Set((input.processNames ?? []).map((n) => clean(n, 260).toLowerCase()).filter(Boolean))].slice(0, 8)
  if (!processNames.length) throw new Error('Checkpoint needs at least one program name to spot this game while it runs.')
  const style = (['quick', 'medium', 'long'] as const).includes(input.style) ? input.style : 'medium'
  const modes = (input.modes ?? []).filter((m) => m === 'solo' || m === 'coop' || m === 'pvp')
  const existing = input.id !== undefined ? list.find((g) => g.id === input.id) : undefined
  if (input.id !== undefined && !existing) throw new Error('That game no longer exists.')
  const clash = list.find((g) => g.id !== existing?.id && g.processNames.some((p) => processNames.includes(p)))
  if (clash) throw new Error(`"${clash.name}" already uses that program. Edit that game instead.`)
  let launch = input.launch ?? null
  if (launch?.kind === 'uri' && !/^com\.epicgames\.launcher:\/\/apps\/[\w%.:-]+\?action=launch&silent=true$/.test(launch.target)) launch = null
  if (launch?.kind === 'exe') launch = { kind: 'exe', path: clean(launch.path, 1000), args: (launch.args ?? []).map((a) => clean(a, 200)).slice(0, 8) }
  return {
    id: existing?.id ?? nextId(list),
    name,
    processNames,
    exePath: input.exePath ? clean(input.exePath, 1000) : null,
    launch,
    source: input.source ?? 'manual',
    style,
    modes: modes.length ? [...new Set(modes)] : ['solo'],
    addedAt: existing?.addedAt ?? now,
    artVersion: existing?.artVersion ?? null
  }
}

/** Which custom game (if any) is running, given the lowercase names of running programs. */
export function matchRunning(list: CustomGame[], running: Set<string>): CustomGame | null {
  return list.find((g) => g.processNames.some((p) => running.has(p))) ?? null
}

/** "C:\\Games\\Hollow Knight\\hollow_knight.exe" → "Hollow Knight"; "VALORANT-Win64-Shipping.exe" → "VALORANT". */
export function nameFromPath(p: string): string {
  const parts = p.replace(/\\/g, '/').split('/').filter(Boolean)
  const app = parts.find((x) => x.endsWith('.app'))
  if (app) return app.replace(/\.app$/, '')
  const GENERIC = /^(game|games|launcher|bin|bin64|win64|win32|x64|x86|binaries|shipping|client|live|retail|release|common)$/i
  const tidy = (x: string) =>
    x
      .replace(/\.exe$/i, '')
      .replace(/([-_ ]?(win64|win32|x64|x86|shipping|dx11|dx12|vulkan))+$/gi, '')
      .replace(/(?<=[a-z])client$/i, '')
      .replace(/[_]+/g, ' ')
      .trim()
  const title = (x: string) => (x === x.toLowerCase() ? x.replace(/\b\w/g, (c) => c.toUpperCase()) : x)
  const file = tidy(parts[parts.length - 1] ?? '')
  if (file.length >= 3 && !GENERIC.test(file)) return title(file)
  for (let i = parts.length - 2; i >= 0; i--) if (!GENERIC.test(parts[i])) return title(tidy(parts[i]))
  return title(file)
}
