// Finds games installed through other launchers, so they can be added in one click.
//  - Epic:  ProgramData\Epic\EpicGamesLauncher\Data\Manifests\*.item (JSON, one per install)
//  - GOG:   HKLM\SOFTWARE\WOW6432Node\GOG.com\Games\<id> (registry, one key per game)
//  - Riot:  ProgramData\Riot Games\RiotClientInstalls.json + Metadata\<product>.live
// Everything is best-effort: a launcher that isn't installed just contributes nothing.
import { execFile } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { CustomGame, FoundGame } from '../shared/types'

/** Dev/testing override for C:\ProgramData (see .env.example). */
const programData = () => process.env.CHECKPOINT_LAUNCHER_ROOT || process.env.ProgramData || 'C:\\ProgramData'

function readJson(file: string): any {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

export function scanEpic(root = programData()): FoundGame[] {
  const dir = join(root, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests')
  let files: string[] = []
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.item'))
  } catch {
    return []
  }
  const out: FoundGame[] = []
  for (const f of files) {
    const m = readJson(join(dir, f))
    if (!m || m.bIsIncompleteInstall || !m.DisplayName || !m.LaunchExecutable || !m.AppName) continue
    if (Array.isArray(m.AppCategories) && m.AppCategories.length && !m.AppCategories.includes('games')) continue
    if (m.MainGameAppName && m.MainGameAppName !== m.AppName) continue // DLC
    const exe = join(String(m.InstallLocation ?? ''), String(m.LaunchExecutable))
    out.push({
      key: `epic:${m.AppName}`,
      name: String(m.DisplayName),
      processNames: [basename(String(m.LaunchExecutable).replace(/\\/g, '/')).toLowerCase()],
      exePath: exe,
      launch: { kind: 'uri', target: `com.epicgames.launcher://apps/${encodeURIComponent(String(m.AppName))}?action=launch&silent=true` },
      source: 'epic',
      style: 'medium',
      modes: ['solo']
    })
  }
  return out
}

/** Parses `reg query <key> /s` output into { subkey: { value: data } }. */
export function parseRegQuery(out: string): Record<string, Record<string, string>> {
  const res: Record<string, Record<string, string>> = {}
  let cur: Record<string, string> | null = null
  for (const line of out.split(/\r?\n/)) {
    if (/^HKEY_/i.test(line)) {
      cur = {}
      res[line.trim()] = cur
    } else if (cur) {
      const m = line.match(/^\s+(\S+)\s+REG_\w+\s+(.*)$/)
      if (m) cur[m[1]] = m[2].trim()
    }
  }
  return res
}

export function gogFromRegistry(out: string): FoundGame[] {
  const out2: FoundGame[] = []
  for (const [key, v] of Object.entries(parseRegQuery(out))) {
    const id = key.split('\\').pop()
    if (!id || !/^\d+$/.test(id) || !v.gameName || !v.exe) continue
    out2.push({
      key: `gog:${id}`,
      name: v.gameName,
      processNames: [basename(v.exe.replace(/\\/g, '/')).toLowerCase()],
      exePath: v.exe,
      launch: { kind: 'exe', path: v.exe },
      source: 'gog',
      style: 'medium',
      modes: ['solo']
    })
  }
  return out2
}

function scanGog(): Promise<FoundGame[]> {
  if (process.platform !== 'win32') return Promise.resolve([])
  return new Promise((resolve) => {
    execFile('reg', ['query', 'HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games', '/s'], { windowsHide: true, timeout: 6000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) =>
      resolve(err ? [] : gogFromRegistry(String(stdout)))
    )
  })
}

const RIOT_PRODUCTS = [
  { product: 'valorant', name: 'VALORANT', processNames: ['valorant-win64-shipping.exe', 'valorant.exe'], style: 'medium' as const, modes: ['pvp' as const] },
  { product: 'league_of_legends', name: 'League of Legends', processNames: ['league of legends.exe'], style: 'medium' as const, modes: ['pvp' as const] }
]

export function scanRiot(root = programData()): FoundGame[] {
  const base = join(root, 'Riot Games')
  const installs = readJson(join(base, 'RiotClientInstalls.json'))
  const client: string | undefined = installs?.rc_default ?? installs?.rc_live
  if (!client) return []
  return RIOT_PRODUCTS.filter((p) => existsSync(join(base, 'Metadata', `${p.product}.live`))).map((p) => ({
    key: `riot:${p.product}`,
    name: p.name,
    processNames: p.processNames,
    exePath: null,
    launch: { kind: 'exe', path: client, args: [`--launch-product=${p.product}`, '--launch-patchline=live'] },
    source: 'riot',
    style: p.style,
    modes: p.modes
  }))
}

/** Everything found across launchers, minus games the user already added. */
export async function scanLaunchers(existing: CustomGame[]): Promise<FoundGame[]> {
  const taken = new Set(existing.flatMap((g) => g.processNames))
  const found = [...scanEpic(), ...(await scanGog()), ...scanRiot()]
  const seen = new Set<string>()
  return found.filter((f) => {
    if (f.processNames.some((p) => taken.has(p)) || seen.has(f.key)) return false
    seen.add(f.key)
    return true
  })
}
