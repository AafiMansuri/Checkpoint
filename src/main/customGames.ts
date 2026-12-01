// OS-facing side of games the user adds: spotting them in the process list, launching
// and closing them. Pure logic lives in customCore.ts.
import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { shell } from 'electron'
import type { CustomGame, GameMeta, OwnedGame, RunningApp } from '../shared/types'
import { matchRunning, metaFor, nameFromPath, ownedFromSessions } from './customCore'
import { customGames, library, metaCache, sessions } from './store'

const isWin = process.platform === 'win32'

function run(cmd: string, args: string[], env?: Record<string, string>, timeout = 6000): Promise<string> {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024, env: env ? { ...process.env, ...env } : undefined }, (err, stdout) =>
      resolve(err ? '' : String(stdout))
    )
  })
}

/** Lowercase names of every running program. Cheap enough to call every few seconds. */
export async function runningProcessNames(): Promise<Set<string>> {
  if (isWin) {
    const out = await run('tasklist', ['/fo', 'csv', '/nh'])
    return new Set(out.split(/\r?\n/).map((l) => l.match(/^"([^"]+)"/)?.[1]?.toLowerCase()).filter((x): x is string => !!x))
  }
  const out = await run('ps', ['-axo', 'comm='])
  return new Set(out.split('\n').map((l) => basename(l.trim()).toLowerCase()).filter(Boolean))
}

/** The custom game that's running right now, if any. */
export async function detectCustom(): Promise<CustomGame | null> {
  const list = customGames.get().list
  if (!list.length) return null
  return matchRunning(list, await runningProcessNames())
}

/** Programs with a visible window, for the "pick from running apps" option. */
export async function listRunningApps(): Promise<RunningApp[]> {
  const known = new Set(customGames.get().list.flatMap((g) => g.processNames))
  const skip = /^(explorer|searchhost|shellexperiencehost|systemsettings|textinputhost|applicationframehost|checkpoint|electron|steam|steamwebhelper|code|finder|dock|windowserver|loginwindow|systemuiserver|controlcenter)(\.exe)?$/i
  let apps: RunningApp[] = []
  if (isWin) {
    const ps = 'Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.Path } | Select-Object ProcessName, Path, MainWindowTitle | ConvertTo-Json -Compress'
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], undefined, 15000)
    try {
      const parsed = JSON.parse(out || '[]')
      apps = (Array.isArray(parsed) ? parsed : [parsed]).map((p: any) => ({
        processName: `${String(p.ProcessName)}.exe`.toLowerCase(),
        path: p.Path ? String(p.Path) : null,
        title: String(p.MainWindowTitle ?? ''),
        suggestedName: p.Path ? nameFromPath(String(p.Path)) : String(p.ProcessName)
      }))
    } catch {
      apps = []
    }
  } else {
    // macOS/Linux (dev): GUI apps live in .app bundles.
    const out = await run('ps', ['-axo', 'comm='])
    apps = out
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /\.app\/Contents\/MacOS\//.test(l) && !/\/(System|Library\/(Apple|Developer))\//.test(l) && !/Helper|Agent|\.xpc\//.test(l))
      .map((p) => ({ processName: basename(p).toLowerCase(), path: p.replace(/\/Contents\/MacOS\/.*$/, ''), title: '', suggestedName: nameFromPath(p) }))
  }
  const seen = new Set<string>()
  return apps.filter((a) => {
    if (skip.test(a.processName) || known.has(a.processName) || seen.has(a.processName)) return false
    seen.add(a.processName)
    return true
  }).sort((a, b) => a.suggestedName.localeCompare(b.suggestedName))
}

export function launchCustom(g: CustomGame, openUri: (u: string) => void): boolean {
  const l = g.launch
  if (l?.kind === 'uri') {
    openUri(l.target)
    return true
  }
  const exe = l?.kind === 'exe' ? l.path : g.exePath
  if (!exe || !existsSync(exe)) return false
  const args = l?.kind === 'exe' ? l.args ?? [] : []
  if (args.length) {
    spawn(exe, args, { cwd: dirname(exe), detached: true, stdio: 'ignore', windowsHide: false }).unref()
  } else {
    void shell.openPath(exe)
  }
  return true
}

/** Politely closes a custom game (like clicking its X), then forces it if it's still open after 10 s. */
export async function closeCustom(g: CustomGame): Promise<void> {
  const names = g.processNames
  if (isWin) {
    // Names go through an environment variable, never into the script text.
    const match = `$n = $env:CP_NAMES -split '\\|'; Get-Process | Where-Object { $n -contains ($_.ProcessName + '.exe').ToLower() }`
    const ps = (script: string) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { CP_NAMES: names.join('|') }, 15000)
    await ps(`${match} | ForEach-Object { $_.CloseMainWindow() | Out-Null }`)
    await new Promise((r) => setTimeout(r, 10_000))
    if (matchRunning([g], await runningProcessNames())) await ps(`${match} | Stop-Process -Force`)
    return
  }
  // Names are stored lowercase, so match case-insensitively (-i).
  for (const n of names) await run('pkill', ['-TERM', '-i', '-x', n])
}

// ---------- Merged views used across the app ----------

/** Steam library plus the user's own games. */
export function allGames(): OwnedGame[] {
  const now = Date.now()
  const list = sessions.get().list
  return [...library.get().games, ...customGames.get().list.map((g) => ownedFromSessions(g, list, now))]
}

export function allMeta(): Map<number, GameMeta> {
  const m = new Map(Object.values(metaCache.get().byId).map((x) => [x.appId, x]))
  for (const g of customGames.get().list) m.set(g.id, metaFor(g))
  return m
}

export function findCustom(id: number): CustomGame | undefined {
  return customGames.get().list.find((g) => g.id === id)
}
