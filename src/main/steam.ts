// Steam Web API client. The API key is ONLY ever sent through `steamApi()`, which refuses
// any host other than api.steampowered.com. Store/SteamSpy metadata calls never include the key.
import type { GameMeta, OwnedGame } from '../shared/types'

const STEAM_API_HOST = 'api.steampowered.com'

export class SteamError extends Error {
  constructor(message: string, public code: 'offline' | 'invalid_key' | 'rate_limited' | 'not_found' | 'private' | 'bad_input' | 'unknown') {
    super(message)
  }
}

async function getJson(url: URL, timeoutMs = 12_000): Promise<unknown> {
  let res: Response
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'User-Agent': 'Checkpoint-Desktop' } })
  } catch {
    throw new SteamError("Can't reach Steam. Check your internet connection and try again.", 'offline')
  }
  if (res.status === 401 || res.status === 403) {
    throw new SteamError('Steam rejected this API key. Double-check that you copied the whole key.', 'invalid_key')
  }
  if (res.status === 429) throw new SteamError('Steam is rate-limiting requests. Wait a minute and try again.', 'rate_limited')
  if (!res.ok) throw new SteamError(`Steam returned an error (HTTP ${res.status}). Try again shortly.`, 'unknown')
  try {
    return await res.json()
  } catch {
    throw new SteamError('Steam sent an unexpected response.', 'unknown')
  }
}

async function steamApi(key: string, path: string, params: Record<string, string>): Promise<any> {
  const url = new URL(`https://${STEAM_API_HOST}/${path}`)
  if (url.hostname !== STEAM_API_HOST || url.protocol !== 'https:') throw new Error('Refusing to send the API key off Steam')
  url.searchParams.set('key', key)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return getJson(url)
}

/** Validates a key with a cheap public call (Valve's own Steam account, which is always public). */
export async function validateKey(key: string): Promise<void> {
  if (!/^[0-9A-Fa-f]{32}$/.test(key)) {
    throw new SteamError('A Steam API key is 32 characters of letters A–F and digits. Check that you copied all of it.', 'bad_input')
  }
  await steamApi(key, 'ISteamUser/GetPlayerSummaries/v2/', { steamids: '76561197960287930' })
}

/** Accepts a profile URL, a 17-digit SteamID64, or a custom URL name. */
export async function resolveProfile(key: string, input: string): Promise<{ steamId: string; personaName: string; avatarUrl: string | null }> {
  const raw = input.trim()
  if (!raw) throw new SteamError('Paste your Steam profile link.', 'bad_input')
  let steamId: string | null = null
  let vanity: string | null = null
  const idMatch = raw.match(/^(7656119\d{10})$/) || raw.match(/\/profiles\/(7656119\d{10})/)
  if (idMatch) steamId = idMatch[1]
  else {
    const v = raw.match(/\/id\/([^/?#\s]+)/)
    if (v) vanity = decodeURIComponent(v[1])
    else if (/^[A-Za-z0-9_-]{2,32}$/.test(raw)) vanity = raw
    else throw new SteamError("That doesn't look like a Steam profile link. It should look like steamcommunity.com/id/yourname or steamcommunity.com/profiles/7656…", 'bad_input')
  }
  if (vanity) {
    const r = await steamApi(key, 'ISteamUser/ResolveVanityURL/v1/', { vanityurl: vanity })
    if (r?.response?.success !== 1) throw new SteamError(`No Steam profile found for "${vanity}". Check the link.`, 'not_found')
    steamId = r.response.steamid
  }
  const s = await steamApi(key, 'ISteamUser/GetPlayerSummaries/v2/', { steamids: steamId! })
  const p = s?.response?.players?.[0]
  if (!p) throw new SteamError('No Steam profile found for that ID.', 'not_found')
  return { steamId: steamId!, personaName: p.personaname ?? 'Player', avatarUrl: p.avatarmedium ?? null }
}

/**
 * Returns the owned games. Steam returns an empty `response` (no error) when the profile's
 * game details are private, so we report that explicitly.
 */
export async function getOwnedGames(key: string, steamId: string): Promise<{ games: OwnedGame[]; private: boolean }> {
  const r = await steamApi(key, 'IPlayerService/GetOwnedGames/v1/', {
    steamid: steamId,
    include_appinfo: '1',
    include_played_free_games: '1'
  })
  const resp = r?.response ?? {}
  if (!('game_count' in resp) && !Array.isArray(resp.games)) return { games: [], private: true }
  const games: OwnedGame[] = (resp.games ?? []).map((g: any) => ({
    appId: g.appid,
    name: g.name ?? `App ${g.appid}`,
    playtimeForever: g.playtime_forever ?? 0,
    playtime2Weeks: g.playtime_2weeks ?? 0,
    lastPlayed: g.rtime_last_played ?? 0
  }))
  return { games, private: false }
}

/**
 * Games shared with this account through Steam Families, via Steam's (undocumented) family
 * endpoints. Steam may only accept a logged-in session for these, not a Web API key; in that
 * case this returns null and the app falls back to the Steam client's local files.
 */
export async function getFamilySharedGames(key: string, steamId: string): Promise<OwnedGame[] | null> {
  try {
    const g = await steamApi(key, 'IFamilyGroupsService/GetFamilyGroupForUser/v1/', {})
    const groupId = g?.response?.family_groupid
    if (!groupId || g?.response?.is_not_member_of_any_group) return null
    const r = await steamApi(key, 'IFamilyGroupsService/GetSharedLibraryApps/v1/', {
      family_groupid: String(groupId),
      steamid: steamId,
      include_own: 'false',
      include_free: 'false',
      include_non_games: 'false'
    })
    const apps = r?.response?.apps
    if (!Array.isArray(apps)) return null
    return apps
      .filter((a: any) => a?.appid && !(Array.isArray(a.owner_steamids) && a.owner_steamids.map(String).includes(steamId)))
      .map((a: any) => ({
        appId: Number(a.appid),
        name: String(a.name ?? `App ${a.appid}`),
        playtimeForever: 0,
        playtime2Weeks: 0,
        lastPlayed: Number(a.rt_last_played ?? 0) || 0,
        source: 'family' as const
      }))
  } catch {
    return null
  }
}

/** Genres and play-mode categories from the Steam store (no key needed). Null if the store has no page. */
export async function fetchStoreDetails(appId: number): Promise<{ genres: string[]; categories: string[] } | null> {
  const d: any = await getJson(new URL(`https://store.steampowered.com/api/appdetails?appids=${appId}&filters=genres,categories`))
  const entry = d?.[appId]
  if (!entry?.success) return null
  return {
    genres: (entry.data?.genres ?? []).map((g: any) => String(g.description)),
    categories: (entry.data?.categories ?? []).map((c: any) => String(c.description))
  }
}

async function fetchSteamSpy(appId: number): Promise<{ tags: string[]; genres: string[] } | null> {
  const s: any = await getJson(new URL(`https://steamspy.com/api.php?request=appdetails&appid=${appId}`))
  const tags = s?.tags && !Array.isArray(s.tags)
    ? Object.entries(s.tags as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 15)
    : []
  const genres = typeof s?.genre === 'string' ? s.genre.split(',').map((x: string) => x.trim()).filter(Boolean) : []
  return tags.length || genres.length ? { tags, genres } : null
}

/** Re-throws "offline" and "rate_limited" so the caller can pause; any other failure just means less data. */
async function soft<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p
  } catch (e) {
    if (e instanceof SteamError && (e.code === 'offline' || e.code === 'rate_limited')) throw e
    return null
  }
}

/** Tags from SteamSpy plus genres and play-mode categories from the Steam store. */
export async function fetchGameMeta(appId: number, existing?: GameMeta): Promise<GameMeta> {
  // Old caches already have tags; only the store categories need filling in.
  const spy = existing && existing.source !== 'none' ? { tags: existing.tags, genres: existing.genres } : await soft(fetchSteamSpy(appId))
  const store = await soft(fetchStoreDetails(appId))
  const genres = spy?.genres.length ? spy.genres : store?.genres ?? []
  return {
    appId,
    tags: spy?.tags ?? [],
    genres,
    categories: store?.categories ?? [],
    fetchedAt: Date.now(),
    source: spy ? 'steamspy' : store?.genres.length ? 'store' : 'none'
  }
}
