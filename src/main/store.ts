// Local persistence: small JSON files in the app's data folder, written atomically.
// (We use JSON rather than SQLite: the data is small and it keeps the app free of
// native modules, so the Windows installer can be built from any OS.)
import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { CustomGame, GameMeta, LoggedEvent, OwnedGame, Plan, Session, Settings } from '../shared/types'

class JsonFile<T> {
  // Loaded lazily on first use, so the data folder can be chosen at startup before anything reads it.
  private loaded: T | null = null
  private timer: NodeJS.Timeout | null = null
  constructor(private file: string, private fallback: () => T) {}
  private get value(): T {
    if (this.loaded === null) this.loaded = this.load()
    return this.loaded
  }
  private set value(v: T) {
    this.loaded = v
  }
  private path(): string {
    return join(app.getPath('userData'), this.file)
  }
  private load(): T {
    try {
      if (existsSync(this.path())) return { ...this.fallback(), ...JSON.parse(readFileSync(this.path(), 'utf8')) }
    } catch (e) {
      console.error(`Could not read ${this.file}, starting fresh`, e)
    }
    return this.fallback()
  }
  get(): T {
    return this.value
  }
  set(v: T): void {
    this.value = v
    this.scheduleSave()
  }
  update(fn: (v: T) => void): void {
    fn(this.value)
    this.scheduleSave()
  }
  private scheduleSave(): void {
    if (this.timer) return
    this.timer = setTimeout(() => this.flush(), 500)
  }
  flush(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const dir = app.getPath('userData')
    mkdirSync(dir, { recursive: true })
    const tmp = this.path() + '.tmp'
    writeFileSync(tmp, JSON.stringify(this.value))
    renameSync(tmp, this.path())
  }
  reset(): void {
    this.value = this.fallback()
    this.flush()
  }
}

export const defaultSettings = (): Settings => ({
  steamId: null,
  personaName: null,
  avatarUrl: null,
  onboarded: false,
  limits: {
    weekdayMinutes: 90,
    weekendMinutes: 180,
    weeklyMinutes: 720,
    warnMinutes: 10,
    forceClose: false,
    graceMinutes: 5,
    extensionsPerDay: 2
  },
  eventLogEnabled: false,
  launchAtLogin: false,
  hiddenGames: []
})

export const settings = new JsonFile<Settings>('settings.json', defaultSettings)
export const sessions = new JsonFile<{ list: Session[] }>('sessions.json', () => ({ list: [] }))
export const library = new JsonFile<{ games: OwnedGame[]; lastSync: number | null; private: boolean; familyApi?: 'ok' | 'unavailable' }>(
  'library.json',
  () => ({ games: [], lastSync: null, private: false })
)
export const metaCache = new JsonFile<{ byId: Record<string, GameMeta> }>('meta.json', () => ({ byId: {} }))
/**
 * Per-day bookkeeping keyed by local date: extensions used, and the extension count at which
 * the "running low" warning was last shown (so each fresh allowance gets one warning).
 */
export const daily = new JsonFile<{ byDay: Record<string, { extensions: number; warnedFor: number }> }>(
  'daily.json',
  () => ({ byDay: {} })
)
export const events = new JsonFile<{ list: LoggedEvent[] }>('events.json', () => ({ list: [] }))
export const plans = new JsonFile<{ list: Plan[] }>('plans.json', () => ({ list: [] }))
export const customGames = new JsonFile<{ list: CustomGame[] }>('custom-games.json', () => ({ list: [] }))

const all = [settings, sessions, library, metaCache, daily, events, plans, customGames]

export function flushAll(): void {
  for (const f of all) {
    try {
      f.flush()
    } catch (e) {
      console.error(e)
    }
  }
}

export function resetAll(): void {
  for (const f of all) f.reset()
  rmSync(join(app.getPath('userData'), 'steam-key.bin'), { force: true })
  rmSync(join(app.getPath('userData'), 'art'), { recursive: true, force: true })
}

/** Records an event only if the user opted in. `force` is for things the user explicitly wrote (feedback). */
export function logEvent(type: string, data?: Record<string, unknown>, force = false): void {
  if (!force && !settings.get().eventLogEnabled) return
  events.update((e) => {
    e.list.push({ t: Date.now(), type, data })
    if (e.list.length > 5000) e.list.splice(0, e.list.length - 5000)
  })
}
