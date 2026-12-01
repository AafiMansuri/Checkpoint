// Reads the Steam client's own files on this PC. This finds games the Web API can't list,
// notably Steam Family Sharing games, which aren't "owned" by the account:
//  - steamapps/appmanifest_<id>.acf exists for every installed game (owned or shared);
//    its LastOwner field is the SteamID that owns the license.
//  - userdata/<accountId>/config/localconfig.vdf records last-played time and playtime
//    for every game this account has launched on this PC.
// Everything here is best-effort: if a file is missing or unreadable, it's skipped.
import { execFile } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseVdf, path as vpath, type VdfNode } from './vdf'

const STEAMID64_BASE = 76561197960265728n

function regQuery(key: string, value: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile('reg', ['query', key, '/v', value], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
      if (err) return resolve(null)
      const m = stdout.match(new RegExp(`${value}\\s+REG_\\w+\\s+(.*)`, 'i'))
      resolve(m ? m[1].trim() : null)
    })
  })
}

export async function steamRoot(): Promise<string | null> {
  // Dev/testing override: point at a folder laid out like Steam's (see .env.example).
  if (process.env.CHECKPOINT_STEAM_DIR) return existsSync(join(process.env.CHECKPOINT_STEAM_DIR, 'steamapps')) ? process.env.CHECKPOINT_STEAM_DIR : null
  const candidates: string[] = []
  if (process.platform === 'win32') {
    const p = await regQuery('HKCU\\Software\\Valve\\Steam', 'SteamPath')
    if (p) candidates.push(p.replace(/\//g, '\\'))
    candidates.push('C:\\Program Files (x86)\\Steam')
  } else if (process.platform === 'darwin') {
    candidates.push(join(homedir(), 'Library', 'Application Support', 'Steam'))
  } else {
    candidates.push(join(homedir(), '.steam', 'steam'), join(homedir(), '.local', 'share', 'Steam'))
  }
  return candidates.find((c) => existsSync(join(c, 'steamapps'))) ?? null
}

function readVdf(file: string): VdfNode | null {
  try {
    return parseVdf(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

export function libraryFolders(root: string): string[] {
  const out = new Set<string>([root])
  const vdf = readVdf(join(root, 'steamapps', 'libraryfolders.vdf'))
  const folders = vdf && vpath(vdf, 'libraryfolders')
  if (folders && typeof folders === 'object') {
    for (const entry of Object.values(folders)) {
      const p = typeof entry === 'object' ? vpath(entry, 'path') : undefined
      if (typeof p === 'string' && p) out.add(p)
    }
  }
  return [...out]
}

export interface InstalledApp {
  appId: number
  name: string
  installDir: string
  lastOwner: string | null
  /** False while a download/update is still in progress. */
  installed: boolean
}

export function installedApps(root: string): InstalledApp[] {
  const apps = new Map<number, InstalledApp>()
  for (const lib of libraryFolders(root)) {
    const dir = join(lib, 'steamapps')
    let files: string[] = []
    try {
      files = readdirSync(dir).filter((f) => /^appmanifest_\d+\.acf$/.test(f))
    } catch {
      continue
    }
    for (const f of files) {
      const state = vpath(readVdf(join(dir, f)) ?? undefined, 'AppState')
      if (!state || typeof state !== 'object') continue
      const appId = Number(vpath(state, 'appid'))
      const name = vpath(state, 'name')
      const installdir = vpath(state, 'installdir')
      const owner = vpath(state, 'LastOwner')
      const flags = Number(vpath(state, 'StateFlags') ?? 4)
      if (!appId || typeof name !== 'string') continue
      apps.set(appId, {
        appId,
        name,
        installDir: join(dir, 'common', typeof installdir === 'string' ? installdir : ''),
        lastOwner: typeof owner === 'string' && owner !== '0' ? owner : null,
        installed: (flags & 4) !== 0 // StateFlags bit 4 = "fully installed"
      })
    }
  }
  return [...apps.values()]
}

export interface LocalPlaytime {
  lastPlayed: number // epoch seconds
  playtime: number // minutes
  playtime2Weeks: number // minutes
}

/** Per-app playtime that the Steam client keeps locally for this account. */
export function localPlaytime(root: string, steamId: string): Map<number, LocalPlaytime> {
  const out = new Map<number, LocalPlaytime>()
  let accountId: string
  try {
    accountId = (BigInt(steamId) - STEAMID64_BASE).toString()
  } catch {
    return out
  }
  const vdf = readVdf(join(root, 'userdata', accountId, 'config', 'localconfig.vdf'))
  const apps = vdf && vpath(vdf, 'UserLocalConfigStore', 'Software', 'Valve', 'Steam', 'apps')
  if (!apps || typeof apps !== 'object') return out
  for (const [id, v] of Object.entries(apps)) {
    if (typeof v !== 'object' || !/^\d+$/.test(id)) continue
    const num = (k: string) => Number(vpath(v, k) ?? 0) || 0
    out.set(Number(id), { lastPlayed: num('LastPlayed'), playtime: num('Playtime'), playtime2Weeks: num('Playtime2wks') })
  }
  return out
}

/** Steam tools that show up as installed apps but aren't games. */
const TOOL_IDS = new Set([228980, 1070560, 1391110, 1628350, 1493710, 250820, 1113280, 1826330, 2180100, 961940])
const TOOL_NAME = /(redistributable|proton|steam linux runtime|steamvr|steamworks|dedicated server|\bsdk\b)/i

export function isTool(app: { appId: number; name: string }): boolean {
  return TOOL_IDS.has(app.appId) || TOOL_NAME.test(app.name)
}
