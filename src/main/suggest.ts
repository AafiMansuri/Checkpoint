// Pure suggestion engine: "I have N minutes, what should I play?"
// Each Steam tag maps to a rough session profile. A game's profile is a vote-rank-weighted
// blend of its tags; we then score how well that fits the time available and mix in personal signals.
import { isLikelyGame, modeLabels, modesFor } from '../shared/modes'
export { isLikelyGame }
import type { GameMeta, OwnedGame, PlayMode, Suggestion } from '../shared/types'

interface Profile {
  min: number // minimum sensible commitment (minutes)
  typical: number
  max: number
  style: string
}

const P = (min: number, typical: number, max: number, style: string): Profile => ({ min, typical, max, style })

export const TAG_PROFILES: Record<string, Profile> = {
  // Short, self-contained sessions
  Roguelike: P(15, 30, 60, 'Quick runs'),
  Roguelite: P(15, 30, 60, 'Quick runs'),
  'Action Roguelike': P(15, 30, 60, 'Quick runs'),
  'Roguelike Deckbuilder': P(20, 40, 75, 'Quick runs'),
  Deckbuilding: P(20, 35, 60, 'Quick runs'),
  'Card Game': P(10, 25, 45, 'A few hands'),
  Arcade: P(5, 20, 40, 'Pick up and play'),
  Puzzle: P(10, 25, 60, 'A few puzzles'),
  Rhythm: P(5, 20, 40, 'A few songs'),
  Fighting: P(10, 25, 60, 'A few matches'),
  'Bullet Hell': P(10, 20, 40, 'Quick runs'),
  "Shoot 'Em Up": P(10, 20, 40, 'Quick runs'),
  'Twin Stick Shooter': P(10, 20, 40, 'Quick runs'),
  'Score Attack': P(5, 15, 30, 'Pick up and play'),
  Casual: P(5, 20, 45, 'Pick up and play'),
  'Party Game': P(15, 30, 60, 'A few rounds'),
  Racing: P(10, 25, 60, 'A few races'),
  Sports: P(15, 30, 60, 'A match or two'),
  'Battle Royale': P(20, 30, 60, 'A match or two'),
  'Auto Battler': P(25, 35, 60, 'A match or two'),
  'Match 3': P(5, 15, 30, 'Pick up and play'),
  'Board Game': P(20, 40, 90, 'A game or two'),
  Platformer: P(15, 35, 60, 'A few levels'),
  'Precision Platformer': P(10, 25, 45, 'A few levels'),
  Idler: P(5, 10, 20, 'Quick check-in'),
  Clicker: P(5, 10, 20, 'Quick check-in'),
  Short: P(20, 45, 90, 'Finish it tonight'),
  // Medium sessions
  PvP: P(20, 40, 75, 'A match or two'),
  Competitive: P(25, 45, 90, 'A match or two'),
  FPS: P(20, 40, 75, 'A match or two'),
  'Hero Shooter': P(20, 40, 75, 'A match or two'),
  MOBA: P(35, 50, 90, 'One full match'),
  Tactical: P(30, 50, 90, 'A mission or two'),
  'Turn-Based Tactics': P(30, 60, 120, 'A mission or two'),
  'Tower Defense': P(15, 30, 60, 'A few maps'),
  'Hack and Slash': P(20, 40, 75, 'A level or two'),
  Metroidvania: P(30, 60, 120, 'Explore a new area'),
  Soulslike: P(40, 75, 150, 'Push past a boss'),
  'Souls-like': P(40, 75, 150, 'Push past a boss'),
  Horror: P(30, 60, 120, 'One tense chapter'),
  'Point & Click': P(30, 45, 90, 'Solve the next scene'),
  'Visual Novel': P(20, 45, 90, 'Read a chapter'),
  'Walking Simulator': P(30, 60, 120, 'Finish it tonight'),
  Adventure: P(30, 60, 120, 'Next chapter'),
  RTS: P(30, 45, 90, 'A match or two'),
  'Co-op': P(30, 60, 120, 'Session with friends'),
  'Online Co-Op': P(30, 60, 120, 'Session with friends'),
  // Long sessions
  'Story Rich': P(45, 90, 180, 'Story progress'),
  RPG: P(60, 100, 180, 'Story progress'),
  JRPG: P(60, 90, 180, 'Story progress'),
  CRPG: P(60, 120, 240, 'Story progress'),
  'Action RPG': P(45, 90, 180, 'Story progress'),
  'Open World': P(60, 120, 240, 'Open-world exploring'),
  Exploration: P(45, 90, 180, 'Open-world exploring'),
  Survival: P(60, 120, 240, 'Long build session'),
  'Open World Survival Craft': P(60, 150, 240, 'Long build session'),
  Crafting: P(45, 90, 180, 'Long build session'),
  'Base Building': P(60, 120, 240, 'Long build session'),
  Sandbox: P(45, 120, 240, 'Long build session'),
  Simulation: P(45, 90, 180, 'Long build session'),
  'City Builder': P(60, 120, 240, 'Long build session'),
  'Colony Sim': P(60, 150, 240, 'Long build session'),
  Management: P(45, 90, 180, 'Long build session'),
  Automation: P(90, 150, 300, 'Long build session'),
  Strategy: P(45, 90, 180, 'A big strategy session'),
  'Grand Strategy': P(90, 180, 300, 'A big strategy session'),
  '4X': P(90, 150, 300, 'A big strategy session'),
  MMORPG: P(60, 120, 240, 'A long MMO session'),
  MMO: P(60, 120, 240, 'A long MMO session'),
  // Games added by the user carry one of these instead of Steam tags.
  'Quick game': P(10, 25, 45, 'Quick session'),
  'Medium game': P(30, 60, 90, 'A regular session'),
  'Long game': P(60, 120, 240, 'A long session')
}

const DEFAULT_PROFILE = P(30, 60, 120, 'A regular session')

export function profileFor(meta: GameMeta | null): { profile: Profile; topTag: string | null; known: boolean } {
  const tags = meta ? [...meta.tags, ...meta.genres] : []
  let wsum = 0, min = 0, typ = 0, max = 0
  let best: { tag: string; w: number; p: Profile } | null = null
  tags.slice(0, 12).forEach((tag, rank) => {
    const p = TAG_PROFILES[tag]
    if (!p) return
    const w = 1 / (rank + 1)
    wsum += w; min += p.min * w; typ += p.typical * w; max += p.max * w
    if (!best || w > best.w) best = { tag, w, p }
  })
  if (!best || wsum === 0) return { profile: DEFAULT_PROFILE, topTag: null, known: false }
  const b = best as { tag: string; w: number; p: Profile }
  const r5 = (v: number) => Math.max(5, Math.round(v / wsum / 5) * 5) // friendlier numbers: 15–55, not 13–53
  return {
    profile: { min: r5(min), typical: r5(typ), max: r5(max), style: b.p.style },
    topTag: b.tag,
    known: true
  }
}

/** How well a session profile fits the available time, 0..1. */
export function fitScore(available: number, p: Profile): number {
  if (available < p.min) return Math.max(0, 1 - (p.min - available) / p.min) * 0.3
  if (available < p.typical) return 0.65 + 0.35 * ((available - p.min) / Math.max(1, p.typical - p.min))
  // More time than a typical session: still fine, but a long game is a better use of a long evening.
  return Math.max(0.45, 1 - 0.3 * Math.log(available / p.typical))
}

function hours(min: number): string {
  if (min < 60) return `${Math.round(min)} min`
  const h = min / 60
  return `${h < 10 ? h.toFixed(1).replace(/\.0$/, '') : Math.round(h)}h`
}

/** Small deterministic daily jitter so the list isn't identical every day. */
function jitter(appId: number, dayKey: string): number {
  let h = 2166136261
  const s = `${appId}:${dayKey}`
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return ((h >>> 0) % 1000) / 1000
}

/** Extra minutes for matchmaking queues, loading and warm-up in online matches. */
export const QUEUE_MINUTES = 10

export interface SuggestOptions {
  mode?: PlayMode
  hidden?: Set<number>
  count?: number
}

export function suggest(
  available: number,
  games: OwnedGame[],
  metaById: Map<number, GameMeta>,
  now: number,
  dayKey: string,
  opts: SuggestOptions = {}
): Suggestion[] {
  const mode = opts.mode ?? 'any'
  const count = opts.count ?? 5
  const nowSec = now / 1000
  const scored: Suggestion[] = []
  for (const g of games) {
    if (opts.hidden?.has(g.appId)) continue
    const meta = metaById.get(g.appId) ?? null
    if (!isLikelyGame(g, meta)) continue
    const m = modesFor(meta)

    // "Who's playing?" filter.
    if (mode === 'solo' && !m.solo) continue
    if (mode === 'friends' && !m.multiplayer) continue
    if (mode === 'competitive' && !m.pvp) continue

    let { profile, topTag, known } = profileFor(meta)
    // Online matches come with queueing and loading time on top of the match itself.
    if (m.matchmade && mode !== 'solo') {
      profile = { ...profile, min: profile.min + QUEUE_MINUTES, typical: profile.typical + QUEUE_MINUTES, max: profile.max + QUEUE_MINUTES }
    }
    const fit = fitScore(available, profile)
    let score = fit * (known ? 1 : 0.6)

    let sessionReason: string
    if (known && topTag) {
      if (available < profile.min) sessionReason = `${topTag} sessions usually need ${profile.min}+ min`
      else sessionReason = `${topTag}: sessions usually run ${profile.min}–${profile.max} min, a good fit for ${available} min`
    } else {
      sessionReason = 'No tags yet, so this is a rough guess on session length'
    }

    // How it's played, relative to who's playing.
    let modeReason: string | null = null
    if (m.matchmade && mode === 'any') {
      // Unasked-for online matches are a poor fit for short windows: you can't pause or leave mid-match.
      if (available < 60) {
        score -= 0.35
        modeReason = "Online matches can't be paused, which makes a short window risky"
      } else score -= 0.1
    } else if (m.matchmade && mode !== 'solo') {
      modeReason = `Includes ~${QUEUE_MINUTES} min for queueing and warm-up`
    }
    if (m.needsOthers && mode === 'any') {
      score -= 0.15
      modeReason = modeReason ?? 'Needs other players to have fun'
    }
    if (mode === 'friends') {
      if (m.coop) {
        score += 0.15
        modeReason = m.localCoop ? 'Co-op, including on one screen: easy to play together' : 'Co-op: team up with friends online'
      } else if (m.pvp) modeReason = modeReason ?? 'Competitive: play with or against friends'
    }
    if (mode === 'solo' && !m.known) score -= 0.1 // can't confirm it has a single-player mode yet

    // A download can eat the whole session, so games that aren't installed rank lower for "now".
    let installReason: string | null = null
    if (g.installed === false) {
      score -= available < 90 ? 0.3 : 0.15
      installReason = 'Not installed yet: plan it for later, or start the download now'
    }

    let personalReason: string | null = null
    const daysSince = g.lastPlayed > 0 ? (nowSec - g.lastPlayed) / 86400 : null
    if (g.playtime2Weeks > 0) {
      score += 0.25
      personalReason = `You're into it lately: ${hours(g.playtime2Weeks)} in the last 2 weeks`
    } else if (g.playtimeForever >= 20 * 60) {
      score += 0.15
      const ago = daysSince !== null && daysSince > 60 ? `, last played ${Math.round(daysSince / 30)} months ago` : ''
      personalReason = `An old favorite: ${hours(g.playtimeForever)} played${ago}`
    } else if (g.playtimeForever === 0) {
      if (profile.typical <= available && profile.min <= 45) {
        score += 0.1
        personalReason = 'From your backlog: you have never launched it'
      } else {
        score -= 0.15
        personalReason = 'Never played, and new games take a while to get into'
      }
    } else if (g.playtimeForever < 120) {
      score += 0.05
      personalReason = `You only tried it briefly (${hours(g.playtimeForever)}), worth another look`
    }

    score += jitter(g.appId, dayKey) * 0.08
    scored.push({
      appId: g.appId,
      name: g.name,
      fitMinutes: [profile.min, profile.max],
      score,
      reasons: [sessionReason, modeReason, personalReason, installReason].filter((r): r is string => !!r),
      style: profile.style,
      modes: modeLabels(m),
      shared: g.source === 'family',
      installed: g.installed === undefined ? null : g.installed
    })
  }

  scored.sort((a, b) => b.score - a.score)
  // Games whose minimum session is clearly longer than the window only appear if nothing else fits.
  const fits = scored.filter((s) => s.fitMinutes[0] <= available * 1.2)
  const pool = fits.length >= Math.min(3, scored.length) ? fits : scored
  // Keep the list varied: at most 2 picks of the same style.
  const out: Suggestion[] = []
  const perStyle = new Map<string, number>()
  for (const s of pool) {
    const n = perStyle.get(s.style) ?? 0
    if (n >= 2) continue
    perStyle.set(s.style, n + 1)
    out.push(s)
    if (out.length >= count) break
  }
  // If variety left the list short, top it up with the next best fits regardless of style.
  for (const s of pool) {
    if (out.length >= count) break
    if (!out.includes(s)) out.push(s)
  }
  return out.sort((a, b) => b.score - a.score)
}
