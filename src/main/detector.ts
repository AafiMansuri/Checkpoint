// Detects which Steam game is running.
// Windows: Steam writes the running game's App ID to HKCU\Software\Valve\Steam\RunningAppID (0 = none).
// Games the user added (Epic, Riot, GOG, standalone) are spotted in the running-process list,
// on any OS. The demo "simulated session" works everywhere too.
import { execFile } from 'node:child_process'
import { closeCustom, detectCustom, findCustom } from './customGames'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const isWin = process.platform === 'win32'
let simulated: number | null = null

export function setSimulated(appId: number | null): void {
  simulated = appId
}
export function getSimulated(): number | null {
  return simulated
}

function regQuery(key: string, value: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile('reg', ['query', key, '/v', value], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
      if (err) return resolve(null)
      const m = stdout.match(new RegExp(`${value}\\s+REG_\\w+\\s+(.*)`, 'i'))
      resolve(m ? m[1].trim() : null)
    })
  })
}

export interface Detection {
  appId: number | null
  simulated: boolean
  steamDetected: boolean
}

export async function detect(): Promise<Detection> {
  if (simulated !== null) return { appId: simulated, simulated: true, steamDetected: isWin }
  let steamDetected = false
  let appId: number | null = null
  if (isWin) {
    const v = await regQuery('HKCU\\Software\\Valve\\Steam', 'RunningAppID')
    if (v !== null) {
      steamDetected = true
      const id = v.startsWith('0x') ? parseInt(v, 16) : parseInt(v, 10)
      appId = id > 0 ? id : null
    }
  }
  // Steam games win; otherwise look for a game the user added.
  if (appId === null) {
    const custom = await detectCustom()
    if (custom) appId = custom.id
  }
  return { appId, simulated: false, steamDetected }
}

/** Finds a game's install folder by reading Steam's library manifests. */
async function installDir(appId: number): Promise<string | null> {
  const steamPath = await regQuery('HKCU\\Software\\Valve\\Steam', 'SteamPath')
  if (!steamPath) return null
  const libs = new Set<string>([steamPath.replace(/\//g, '\\')])
  try {
    const vdf = readFileSync(join(steamPath, 'steamapps', 'libraryfolders.vdf'), 'utf8')
    for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) libs.add(m[1].replace(/\\\\/g, '\\'))
  } catch {
    /* single library */
  }
  for (const lib of libs) {
    const manifest = join(lib, 'steamapps', `appmanifest_${appId}.acf`)
    if (!existsSync(manifest)) continue
    const m = readFileSync(manifest, 'utf8').match(/"installdir"\s+"([^"]+)"/)
    if (m) return join(lib, 'steamapps', 'common', m[1])
  }
  return null
}

function powershell(script: string, env: Record<string, string>): Promise<void> {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { windowsHide: true, timeout: 15000, env: { ...process.env, ...env } },
      () => resolve()
    )
  })
}

/**
 * Closes a game: first politely (like clicking the window's X, so games can prompt to save),
 * then forcefully after a short wait if it's still running.
 */
export async function closeGame(appId: number): Promise<boolean> {
  const custom = appId < 0 ? findCustom(appId) : undefined
  if (custom) {
    await closeCustom(custom)
    return true
  }
  if (!isWin) return false
  const dir = await installDir(appId)
  if (!dir) return false
  // The folder is passed via an environment variable, never interpolated into the script.
  const match = `Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith($env:CP_DIR, [System.StringComparison]::OrdinalIgnoreCase) }`
  await powershell(`${match} | ForEach-Object { $_.CloseMainWindow() | Out-Null }`, { CP_DIR: dir })
  await new Promise((r) => setTimeout(r, 10_000))
  const still = await detect()
  if (still.appId === appId) await powershell(`${match} | Stop-Process -Force`, { CP_DIR: dir })
  return true
}
